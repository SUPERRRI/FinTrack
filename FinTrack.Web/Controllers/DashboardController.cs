using FinTrack.Web.Data;
using FinTrack.Web.Models;
using FinTrack.Web.Services;
using FinTrack.Web.ViewModels;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using System.Globalization;

namespace FinTrack.Web.Controllers;

[Authorize]
public sealed class DashboardController(
    FinTrackDbContext db,
    UserManager<ApplicationUser> userManager,
    IWalletBalanceService walletBalances,
    INotificationService notificationService,
    ILogger<DashboardController> logger) : Controller
{
    private static readonly string[] ChartColors =
    ["#7168ec", "#25b99a", "#f2b45f", "#79a8ef", "#d47eaa", "#8c9aad", "#d18a55", "#66a6a1"];

    public async Task<IActionResult> Index(CancellationToken cancellationToken)
    {
        var user = await userManager.GetUserAsync(User);
        if (user is null) return Challenge();

        var today = DateOnly.FromDateTime(DateTime.Today);
        var monthStart = new DateOnly(today.Year, today.Month, 1);
        var nextMonthStart = monthStart.AddMonths(1);
        var previousMonthStart = monthStart.AddMonths(-1);
        var chartStart = monthStart.AddMonths(-11);

        var model = new DashboardViewModel
        {
            DisplayName = UserDisplayHelper.GetDisplayName(user),
            Email = user.Email ?? string.Empty,
            AvatarUrl = UserDisplayHelper.GetSafeAvatarUrl(user.AvatarPath),
            PreferredTheme = UserDisplayHelper.NormalizeTheme(user.PreferredTheme),
            CurrencyFormat = UserDisplayHelper.NormalizeCurrencyFormat(user.CurrencyFormat),
            DatabaseConnected = await db.Database.CanConnectAsync(cancellationToken)
        };

        if (!model.DatabaseConnected)
        {
            logger.LogWarning("Dashboard dibuka, tetapi koneksi database tidak tersedia untuk pengguna {UserId}.", user.Id);
            return View(model);
        }

        // Global query filter di FinTrackDbContext membatasi semua data ke UserId yang sedang login.
        var wallets = await db.Wallets.AsNoTracking()
            .Where(wallet => !wallet.IsArchived)
            .OrderBy(wallet => wallet.Name)
            .ToListAsync(cancellationToken);

        var balanceMap = await walletBalances.GetBalancesAsync(wallets, cancellationToken);
        model.ActiveWalletCount = wallets.Count;
        model.TotalBalance = wallets.Sum(wallet => balanceMap.GetValueOrDefault(wallet.Id));

        var chartTransactions = await db.Transactions.AsNoTracking()
            .Where(transaction => transaction.TransactionDate >= chartStart && transaction.TransactionDate < nextMonthStart)
            .Include(transaction => transaction.Category)
            .Include(transaction => transaction.Wallet)
            .ToListAsync(cancellationToken);

        var currentMonthTransactions = chartTransactions
            .Where(transaction => transaction.TransactionDate >= monthStart && transaction.TransactionDate < nextMonthStart)
            .ToList();
        var previousMonthTransactions = chartTransactions
            .Where(transaction => transaction.TransactionDate >= previousMonthStart && transaction.TransactionDate < monthStart)
            .ToList();

        model.CurrentIncome = currentMonthTransactions.Where(t => t.Type == TransactionType.Income).Sum(t => t.Amount);
        model.CurrentExpense = currentMonthTransactions.Where(t => t.Type == TransactionType.Expense).Sum(t => t.Amount);
        var previousIncome = previousMonthTransactions.Where(t => t.Type == TransactionType.Income).Sum(t => t.Amount);
        var previousExpense = previousMonthTransactions.Where(t => t.Type == TransactionType.Expense).Sum(t => t.Amount);
        model.IncomeComparison = BuildComparison(model.CurrentIncome, previousIncome, higherIsBetter: true);
        model.ExpenseComparison = BuildComparison(model.CurrentExpense, previousExpense, higherIsBetter: false);

        var budgets = await db.Budgets.AsNoTracking()
            .Include(budget => budget.Category)
            .Where(budget => budget.Year == today.Year && budget.Month == today.Month)
            .ToListAsync(cancellationToken);
        model.TotalBudget = budgets.Sum(budget => budget.LimitAmount);
        var budgetCategoryIds = budgets.Select(budget => budget.CategoryId).ToHashSet();
        model.BudgetSpent = currentMonthTransactions
            .Where(t => t.Type == TransactionType.Expense && budgetCategoryIds.Contains(t.CategoryId))
            .Sum(t => t.Amount);
        model.BudgetRemaining = model.TotalBudget - model.BudgetSpent;

        model.Cashflow = Enumerable.Range(0, 12)
            .Select(offset => monthStart.AddMonths(offset - 11))
            .Select(month =>
            {
                var monthEnd = month.AddMonths(1);
                var monthRows = chartTransactions.Where(t => t.TransactionDate >= month && t.TransactionDate < monthEnd);
                return new CashflowPointViewModel
                {
                    MonthLabel = month.ToDateTime(TimeOnly.MinValue).ToString("MMM", CultureInfo.GetCultureInfo("id-ID")),
                    MonthKey = month.ToString("yyyy-MM"),
                    Income = monthRows.Where(t => t.Type == TransactionType.Income).Sum(t => t.Amount),
                    Expense = monthRows.Where(t => t.Type == TransactionType.Expense).Sum(t => t.Amount)
                };
            }).ToList();

        var expenseGroups = currentMonthTransactions
            .Where(t => t.Type == TransactionType.Expense)
            .GroupBy(t => t.Category.Name)
            .Select(group => new { Name = group.Key, Amount = group.Sum(t => t.Amount) })
            .OrderByDescending(group => group.Amount)
            .ToList();
        var totalCategoryExpense = expenseGroups.Sum(group => group.Amount);
        var visibleExpenseGroups = expenseGroups.Take(4).ToList();
        if (expenseGroups.Count > 4)
        {
            visibleExpenseGroups.Add(new { Name = "Kategori lainnya", Amount = expenseGroups.Skip(4).Sum(group => group.Amount) });
        }
        model.ExpenseCategories = visibleExpenseGroups.Select((group, index) => new ExpenseCategoryViewModel
        {
            Name = group.Name,
            Amount = group.Amount,
            Percentage = totalCategoryExpense > 0 ? decimal.Round(group.Amount / totalCategoryExpense * 100m, 1) : 0,
            Color = ChartColors[index % ChartColors.Length]
        }).ToList();

        var recentTransactions = await db.Transactions.AsNoTracking()
            .Include(transaction => transaction.Category)
            .Include(transaction => transaction.Wallet)
            .OrderByDescending(transaction => transaction.TransactionDate)
            .ThenByDescending(transaction => transaction.CreatedAtUtc)
            .Take(6)
            .ToListAsync(cancellationToken);
        model.RecentTransactions = recentTransactions.Select(transaction => new RecentTransactionViewModel
        {
            Name = transaction.Name,
            Note = transaction.Note ?? (transaction.Type == TransactionType.Income ? "Pemasukan" : "Pengeluaran"),
            CategoryName = transaction.Category.Name,
            WalletName = transaction.Wallet.Name,
            Amount = transaction.Amount,
            TransactionDate = transaction.TransactionDate,
            IsIncome = transaction.Type == TransactionType.Income,
            IconClass = GetCategoryIcon(transaction.Category.Name, transaction.Type),
            IconTheme = transaction.Type == TransactionType.Income ? "salary" : GetCategoryTheme(transaction.Category.Name)
        }).ToList();

        var pendingReminderBills = await db.BillReminders.AsNoTracking()
            .Where(bill => bill.Status == BillStatus.Pending && !bill.IsArchived && bill.IsReminderEnabled)
            .OrderBy(bill => bill.DueDate)
            .ToListAsync(cancellationToken);

        var dueReminderBills = pendingReminderBills
            .Where(bill => today >= bill.DueDate.AddDays(-bill.ReminderDaysBefore))
            .ToList();

        model.UpcomingBills = dueReminderBills.Take(4).Select(bill =>
        {
            var daysUntilDue = bill.DueDate.DayNumber - today.DayNumber;
            var dueLabel = daysUntilDue < 0 ? $"Terlambat {Math.Abs(daysUntilDue)} hari"
                : daysUntilDue == 0 ? "Jatuh tempo hari ini" : $"Jatuh tempo {daysUntilDue} hari lagi";
            return new UpcomingBillViewModel
            {
                Name = bill.Name,
                Amount = bill.Amount,
                DueDate = bill.DueDate,
                DueLabel = dueLabel,
                IsOverdue = daysUntilDue < 0
            };
        }).ToList();

        var activeGoals = await db.SavingsGoals.AsNoTracking().Where(goal => !goal.IsArchived).ToListAsync(cancellationToken);
        if (activeGoals.Count > 0)
        {
            var goalIds = activeGoals.Select(goal => goal.Id).ToArray();
            var savedByGoal = await db.GoalContributions.AsNoTracking()
                .Where(contribution => goalIds.Contains(contribution.SavingsGoalId))
                .GroupBy(contribution => contribution.SavingsGoalId)
                .Select(group => new { GoalId = group.Key, Total = group.Sum(item => item.Amount) })
                .ToDictionaryAsync(item => item.GoalId, item => item.Total, cancellationToken);

            var featuredGoal = activeGoals
                .Select(goal => new { Goal = goal, Saved = GetAmount(savedByGoal, goal.Id) })
                .OrderBy(item => item.Saved >= item.Goal.TargetAmount ? 1 : 0)
                .ThenBy(item => item.Goal.TargetDate ?? DateOnly.MaxValue)
                .First();

            var targetAmount = featuredGoal.Goal.TargetAmount;
            var progress = targetAmount > 0 ? Math.Clamp(featuredGoal.Saved / targetAmount * 100m, 0m, 100m) : 0m;
            model.FeaturedGoal = new SavingsGoalSummaryViewModel
            {
                Name = featuredGoal.Goal.Name,
                SavedAmount = featuredGoal.Saved,
                TargetAmount = targetAmount,
                ProgressPercentage = decimal.Round(progress, 1),
                IsCompleted = targetAmount > 0 && featuredGoal.Saved >= targetAmount,
                TargetDate = featuredGoal.Goal.TargetDate
            };
        }

        await notificationService.SyncAsync(user, cancellationToken);
        model.UnreadNotificationCount = await db.Notifications.AsNoTracking()
            .CountAsync(notification => notification.ReadAtUtc == null, cancellationToken);
        model.Notifications = await notificationService.GetRecentAsync(5, cancellationToken);

        return View(model);
    }

    [HttpPost]
    [ValidateAntiForgeryToken]
    public async Task<IActionResult> SetTheme(string theme)
    {
        if (theme is not ("light" or "dark")) return BadRequest();
        var user = await userManager.GetUserAsync(User);
        if (user is null) return Challenge();

        user.PreferredTheme = theme;
        var result = await userManager.UpdateAsync(user);
        if (!result.Succeeded)
            logger.LogWarning("Gagal menyimpan preferensi tema untuk pengguna {UserId}: {Errors}", user.Id,
                string.Join("; ", result.Errors.Select(error => error.Description)));

        return RedirectToAction(nameof(Index));
    }

    private static decimal GetAmount(IReadOnlyDictionary<int, decimal> totals, int id)
        => totals.TryGetValue(id, out var value) ? value : 0m;

    private static ComparisonViewModel BuildComparison(decimal current, decimal previous, bool higherIsBetter)
    {
        if (previous <= 0)
            return new ComparisonViewModel { Label = "Belum ada data bulan lalu", CssClass = "neutral", IconClass = "bi-dash" };
        var change = (current - previous) / previous * 100m;
        var favorable = higherIsBetter ? change >= 0 : change <= 0;
        return new ComparisonViewModel
        {
            Label = $"{Math.Abs(change):0.0}% dari bulan lalu",
            CssClass = favorable ? "positive" : "negative",
            IconClass = change >= 0 ? "bi-arrow-up-right" : "bi-arrow-down-right"
        };
    }

    private static string GetCategoryIcon(string name, TransactionType type)
    {
        if (type == TransactionType.Income)
            return name.Contains("gaji", StringComparison.OrdinalIgnoreCase) ? "bi-briefcase" : "bi-arrow-down-left";
        if (name.Contains("makan", StringComparison.OrdinalIgnoreCase)) return "bi-cup-hot";
        if (name.Contains("transport", StringComparison.OrdinalIgnoreCase)) return "bi-train-front";
        if (name.Contains("belanja", StringComparison.OrdinalIgnoreCase)) return "bi-bag";
        if (name.Contains("tagihan", StringComparison.OrdinalIgnoreCase)) return "bi-receipt";
        if (name.Contains("kesehatan", StringComparison.OrdinalIgnoreCase)) return "bi-heart-pulse";
        return "bi-arrow-up-right";
    }

    private static string GetCategoryTheme(string name)
    {
        if (name.Contains("makan", StringComparison.OrdinalIgnoreCase)) return "food";
        if (name.Contains("transport", StringComparison.OrdinalIgnoreCase)) return "transport";
        if (name.Contains("belanja", StringComparison.OrdinalIgnoreCase)) return "shopping";
        return "other";
    }
}
