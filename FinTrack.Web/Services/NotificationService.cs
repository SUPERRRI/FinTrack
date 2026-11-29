using System.Globalization;
using FinTrack.Web.Data;
using FinTrack.Web.Models;
using FinTrack.Web.ViewModels;
using Microsoft.EntityFrameworkCore;

namespace FinTrack.Web.Services;

public interface INotificationService
{
    Task SyncAsync(ApplicationUser user, CancellationToken ct = default);
    Task<List<DashboardNotificationViewModel>> GetRecentAsync(int take = 5, CancellationToken ct = default);
}

/// <summary>
/// Generates user notifications based on NotifyBills, NotifyBudgets, and MonthlySummary preferences.
/// </summary>
public sealed class NotificationService(FinTrackDbContext db) : INotificationService
{
    public async Task SyncAsync(ApplicationUser user, CancellationToken ct = default)
    {
        var today = DateOnly.FromDateTime(DateTime.Today);
        var monthStart = new DateOnly(today.Year, today.Month, 1);
        var nextMonthStart = monthStart.AddMonths(1);
        var toAdd = new List<AppNotification>();

        if (user.NotifyBills)
        {
            var pendingBills = await db.BillReminders.AsNoTracking()
                .Where(b => b.Status == BillStatus.Pending && !b.IsArchived && b.IsReminderEnabled)
                .ToListAsync(ct);

            var dueBills = pendingBills
                .Where(b => today >= b.DueDate.AddDays(-b.ReminderDaysBefore))
                .ToList();

            if (dueBills.Count > 0)
            {
                var dueIds = dueBills.Select(b => b.Id).ToArray();
                var notifiedIds = (await db.Notifications.AsNoTracking()
                    .Where(n => n.Type == NotificationType.BillReminder
                        && n.RelatedEntityType == "BillReminder"
                        && n.RelatedEntityId.HasValue
                        && dueIds.Contains(n.RelatedEntityId.Value))
                    .Select(n => n.RelatedEntityId!.Value)
                    .ToListAsync(ct)).ToHashSet();

                foreach (var bill in dueBills.Where(b => !notifiedIds.Contains(b.Id)))
                {
                    var daysUntilDue = bill.DueDate.DayNumber - today.DayNumber;
                    var timing = daysUntilDue < 0 ? $"terlambat {Math.Abs(daysUntilDue)} hari"
                        : daysUntilDue == 0 ? "jatuh tempo hari ini"
                        : $"jatuh tempo {daysUntilDue} hari lagi";

                    toAdd.Add(new AppNotification
                    {
                        UserId = user.Id,
                        Type = NotificationType.BillReminder,
                        RelatedEntityType = "BillReminder",
                        RelatedEntityId = bill.Id,
                        Title = $"Pengingat tagihan: {bill.Name}",
                        Message = $"Tagihan sebesar Rp {bill.Amount:N0} {timing} ({bill.DueDate:dd MMM yyyy}).",
                        CreatedAtUtc = DateTime.UtcNow
                    });
                }
            }
        }

        if (user.NotifyBudgets)
        {
            var budgets = await db.Budgets.AsNoTracking()
                .Include(b => b.Category)
                .Where(b => b.Year == today.Year && b.Month == today.Month && b.LimitAmount > 0)
                .ToListAsync(ct);

            if (budgets.Count > 0)
            {
                var categoryIds = budgets.Select(b => b.CategoryId).ToArray();
                var spentByCategory = await db.Transactions.AsNoTracking()
                    .Where(t => t.Type == TransactionType.Expense
                        && t.TransactionDate >= monthStart
                        && t.TransactionDate < nextMonthStart
                        && categoryIds.Contains(t.CategoryId))
                    .GroupBy(t => t.CategoryId)
                    .Select(g => new { CategoryId = g.Key, Total = g.Sum(t => t.Amount) })
                    .ToDictionaryAsync(x => x.CategoryId, x => x.Total, ct);

                var monthKey = $"{today:yyyy-MM}";
                var existingKeys = (await db.Notifications.AsNoTracking()
                    .Where(n => n.Type == NotificationType.BudgetWarning
                        && n.RelatedEntityId.HasValue
                        && n.RelatedEntityType != null
                        && n.RelatedEntityType.StartsWith($"Budget:{monthKey}:"))
                    .Select(n => new { n.RelatedEntityId, n.RelatedEntityType })
                    .ToListAsync(ct))
                    .Select(x => (x.RelatedEntityId!.Value, x.RelatedEntityType!))
                    .ToHashSet();

                foreach (var budget in budgets)
                {
                    var spent = spentByCategory.GetValueOrDefault(budget.CategoryId);
                    var ratio = spent / budget.LimitAmount;
                    if (ratio < 0.8m) continue;

                    var tier = spent > budget.LimitAmount ? "Over" : "Near";
                    var entityType = $"Budget:{monthKey}:{tier}";
                    if (existingKeys.Contains((budget.Id, entityType))) continue;

                    toAdd.Add(new AppNotification
                    {
                        UserId = user.Id,
                        Type = NotificationType.BudgetWarning,
                        RelatedEntityType = entityType,
                        RelatedEntityId = budget.Id,
                        Title = spent > budget.LimitAmount
                            ? $"Anggaran terlampaui: {budget.Category.Name}"
                            : $"Anggaran hampir habis: {budget.Category.Name}",
                        Message = $"Pengeluaran Rp {spent:N0} dari batas Rp {budget.LimitAmount:N0} ({ratio * 100m:0.#}%).",
                        CreatedAtUtc = DateTime.UtcNow
                    });
                }
            }
        }

        if (user.MonthlySummary)
        {
            var prevMonthStart = monthStart.AddMonths(-1);
            var summaryKey = $"MonthlySummary:{prevMonthStart:yyyy-MM}";
            var alreadyExists = await db.Notifications.AsNoTracking()
                .AnyAsync(n => n.Type == NotificationType.MonthlySummary && n.RelatedEntityType == summaryKey, ct);

            if (!alreadyExists)
            {
                var prevItems = await db.Transactions.AsNoTracking()
                    .Where(t => t.TransactionDate >= prevMonthStart && t.TransactionDate < monthStart)
                    .Select(t => new { t.Type, t.Amount })
                    .ToListAsync(ct);

                if (prevItems.Count > 0)
                {
                    var income = prevItems.Where(t => t.Type == TransactionType.Income).Sum(t => t.Amount);
                    var expense = prevItems.Where(t => t.Type == TransactionType.Expense).Sum(t => t.Amount);
                    var monthLabel = prevMonthStart.ToDateTime(TimeOnly.MinValue)
                        .ToString("MMMM yyyy", CultureInfo.GetCultureInfo("id-ID"));

                    toAdd.Add(new AppNotification
                    {
                        UserId = user.Id,
                        Type = NotificationType.MonthlySummary,
                        RelatedEntityType = summaryKey,
                        Title = $"Ringkasan bulanan: {monthLabel}",
                        Message = $"Pemasukan Rp {income:N0} · Pengeluaran Rp {expense:N0} · Arus kas bersih Rp {income - expense:N0}.",
                        CreatedAtUtc = DateTime.UtcNow
                    });
                }
            }
        }

        if (toAdd.Count > 0)
        {
            db.Notifications.AddRange(toAdd);
            await db.SaveChangesAsync(ct);
        }
    }

    public Task<List<DashboardNotificationViewModel>> GetRecentAsync(int take = 5, CancellationToken ct = default)
        => db.Notifications.AsNoTracking()
            .OrderBy(n => n.ReadAtUtc == null ? 0 : 1)
            .ThenByDescending(n => n.CreatedAtUtc)
            .Take(take)
            .Select(n => new DashboardNotificationViewModel
            {
                Id = n.Id,
                Title = n.Title,
                Message = n.Message,
                CreatedAtUtc = n.CreatedAtUtc,
                IsRead = n.ReadAtUtc != null
            })
            .ToListAsync(ct);
}
