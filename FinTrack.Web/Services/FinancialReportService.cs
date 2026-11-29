using FinTrack.Web.Data;
using FinTrack.Web.Models;
using FinTrack.Web.ViewModels;
using Microsoft.EntityFrameworkCore;

namespace FinTrack.Web.Services;

public sealed class FinancialReportService(FinTrackDbContext db, IWalletBalanceService walletBalances)
{
    public const int MaxReportDays = 1827; // ~5 tahun
    public const int MaxWebTransactionRows = 200;
    public const int MaxExportTransactionRows = 5000;
    private static readonly DateOnly MinSafeDate = new(2000, 1, 1);
    private static readonly DateOnly MaxSafeDate = new(9998, 12, 31);

    public async Task<FinancialReportViewModel> BuildAsync(
        string userId, DateOnly from, DateOnly to, int? walletId, CancellationToken ct, int maxTransactionRows = MaxWebTransactionRows)
    {
        if (from > to) (from, to) = (to, from);
        if (from < MinSafeDate) from = MinSafeDate;
        if (to > MaxSafeDate) to = MaxSafeDate;
        if (from > to) from = to;
        if (to.DayNumber - from.DayNumber > MaxReportDays)
            from = to.AddDays(-MaxReportDays);

        var wallets = await db.Wallets.AsNoTracking()
            .Where(x => x.UserId == userId && !x.IsArchived)
            .OrderBy(x => x.Name).ToListAsync(ct);

        if (walletId.HasValue && wallets.All(x => x.Id != walletId.Value))
            walletId = null;

        var query = db.Transactions.AsNoTracking()
            .Where(x => x.UserId == userId && x.TransactionDate >= from && x.TransactionDate <= to);
        if (walletId.HasValue) query = query.Where(x => x.WalletId == walletId.Value);

        var transactionCount = await query.CountAsync(ct);
        var totalsByType = await query
            .GroupBy(x => x.Type)
            .Select(g => new { Type = g.Key, Total = g.Sum(x => x.Amount) })
            .ToDictionaryAsync(x => x.Type, x => x.Total, ct);

        var income = totalsByType.GetValueOrDefault(TransactionType.Income);
        var expense = totalsByType.GetValueOrDefault(TransactionType.Expense);

        var expenses = await query
            .Where(x => x.Type == TransactionType.Expense)
            .GroupBy(x => new { x.Category.Name, x.Category.Icon, x.Category.Color })
            .Select(g => new ReportCategoryRow
            {
                Name = g.Key.Name,
                Icon = g.Key.Icon,
                Color = g.Key.Color,
                Amount = g.Sum(x => x.Amount),
                Count = g.Count()
            })
            .OrderByDescending(x => x.Amount)
            .ToListAsync(ct);
        foreach (var row in expenses)
            row.Percentage = expense > 0 ? Math.Round(row.Amount / expense * 100m, 1) : 0;

        var rowLimit = Math.Clamp(maxTransactionRows, 1, MaxExportTransactionRows);
        var transactions = await query
            .Include(x => x.Category).Include(x => x.Wallet)
            .OrderByDescending(x => x.TransactionDate).ThenByDescending(x => x.Id)
            .Take(rowLimit)
            .Select(x => new ReportTransactionRow
            {
                Date = x.TransactionDate,
                Name = x.Name,
                Note = x.Note,
                Category = x.Category.Name,
                Wallet = x.Wallet.Name,
                Type = x.Type,
                Amount = x.Amount
            })
            .ToListAsync(ct);

        var idCulture = new System.Globalization.CultureInfo("id-ID");
        var monthStart = new DateOnly(from.Year, from.Month, 1);
        var monthEnd = new DateOnly(to.Year, to.Month, 1);

        var monthlyAggregates = await query
            .GroupBy(x => new { x.TransactionDate.Year, x.TransactionDate.Month, x.Type })
            .Select(g => new { g.Key.Year, g.Key.Month, g.Key.Type, Total = g.Sum(x => x.Amount) })
            .ToListAsync(ct);

        var monthRows = new List<ReportMonthRow>();
        for (var month = monthStart; month <= monthEnd; month = month.AddMonths(1))
        {
            monthRows.Add(new ReportMonthRow
            {
                Label = month.ToDateTime(TimeOnly.MinValue).ToString("MMM yyyy", idCulture),
                Income = monthlyAggregates.FirstOrDefault(x => x.Year == month.Year && x.Month == month.Month && x.Type == TransactionType.Income)?.Total ?? 0m,
                Expense = monthlyAggregates.FirstOrDefault(x => x.Year == month.Year && x.Month == month.Month && x.Type == TransactionType.Expense)?.Total ?? 0m
            });
        }

        List<ReportMonthRow> trendRows;
        if (monthRows.Count > 1)
        {
            trendRows = monthRows;
        }
        else
        {
            var trendStart = monthEnd.AddMonths(-6);
            var trendEndExclusive = monthEnd.AddMonths(1);
            var trendQuery = db.Transactions.AsNoTracking()
                .Where(x => x.UserId == userId && x.TransactionDate >= trendStart && x.TransactionDate < trendEndExclusive);
            if (walletId.HasValue) trendQuery = trendQuery.Where(x => x.WalletId == walletId.Value);
            var trendItems = await trendQuery
                .GroupBy(x => new { x.TransactionDate.Year, x.TransactionDate.Month, x.Type })
                .Select(g => new { g.Key.Year, g.Key.Month, g.Key.Type, Total = g.Sum(x => x.Amount) })
                .ToListAsync(ct);

            trendRows = new List<ReportMonthRow>(7);
            for (var month = trendStart; month <= monthEnd; month = month.AddMonths(1))
            {
                trendRows.Add(new ReportMonthRow
                {
                    Label = month.ToDateTime(TimeOnly.MinValue).ToString("MMM", idCulture),
                    Income = trendItems.FirstOrDefault(x => x.Year == month.Year && x.Month == month.Month && x.Type == TransactionType.Income)?.Total ?? 0m,
                    Expense = trendItems.FirstOrDefault(x => x.Year == month.Year && x.Month == month.Month && x.Type == TransactionType.Expense)?.Total ?? 0m
                });
            }
        }

        var (prevFrom, prevTo) = from.Day == 1 && from.Year == to.Year && from.Month == to.Month
            ? (from.AddMonths(-1), from.AddDays(-1))
            : (from.AddDays(-(to.DayNumber - from.DayNumber + 1)), from.AddDays(-1));
        var prevQuery = db.Transactions.AsNoTracking()
            .Where(x => x.UserId == userId && x.TransactionDate >= prevFrom && x.TransactionDate <= prevTo);
        if (walletId.HasValue) prevQuery = prevQuery.Where(x => x.WalletId == walletId.Value);
        var prevItems = await prevQuery.Select(x => new { x.Type, x.Amount }).ToListAsync(ct);
        var previousIncome = prevItems.Where(x => x.Type == TransactionType.Income).Sum(x => x.Amount);
        var previousExpense = prevItems.Where(x => x.Type == TransactionType.Expense).Sum(x => x.Amount);

        var budgetMonthStart = new DateOnly(to.Year, to.Month, 1);
        var budgetMonthEnd = budgetMonthStart.AddMonths(1);
        var monthBudgets = await db.Budgets.AsNoTracking()
            .Include(x => x.Category)
            .Where(x => x.UserId == userId && x.Year == to.Year && x.Month == to.Month)
            .OrderBy(x => x.Category.Name)
            .ToListAsync(ct);
        var spentByCategory = await db.Transactions.AsNoTracking()
            .Where(x => x.UserId == userId && x.Type == TransactionType.Expense && x.TransactionDate >= budgetMonthStart && x.TransactionDate < budgetMonthEnd)
            .GroupBy(x => x.CategoryId)
            .Select(g => new { CategoryId = g.Key, Spent = g.Sum(x => x.Amount) })
            .ToDictionaryAsync(x => x.CategoryId, x => x.Spent, ct);
        var budgetRows = monthBudgets.Select(b => new ReportBudgetRow
        {
            Category = b.Category.Name,
            LimitAmount = b.LimitAmount,
            SpentAmount = spentByCategory.GetValueOrDefault(b.CategoryId)
        }).ToList();

        var targetWallets = wallets.Where(x => !walletId.HasValue || x.Id == walletId.Value).ToList();
        var balanceMap = await walletBalances.GetBalancesAsync(targetWallets, ct);
        var balances = targetWallets.Select(wallet => new ReportWalletBalanceRow
        {
            Name = wallet.Name,
            Type = wallet.Type,
            Balance = balanceMap.GetValueOrDefault(wallet.Id)
        }).ToList();

        return new FinancialReportViewModel
        {
            DateFrom = from, DateTo = to, WalletId = walletId,
            Wallets = wallets.Select(x => new ReportWalletOption { Id = x.Id, Name = x.Name }).ToList(),
            Income = income, Expense = expense, TransactionCount = transactionCount,
            IsTransactionListTruncated = transactionCount > transactions.Count,
            TotalBalance = balances.Sum(x => x.Balance),
            MonthlyCashFlow = monthRows, TrendCashFlow = trendRows,
            ExpenseCategories = expenses,
            Budgets = budgetRows,
            BudgetMonthLabel = budgetMonthStart.ToDateTime(TimeOnly.MinValue).ToString("MMMM yyyy", idCulture),
            PreviousIncome = previousIncome,
            PreviousExpense = previousExpense,
            Transactions = transactions,
            WalletBalances = balances
        };
    }
}
