using FinTrack.Web.Data;
using FinTrack.Web.Models;
using Microsoft.EntityFrameworkCore;

namespace FinTrack.Web.Services;

/// <summary>
/// Computes wallet balances dynamically from initial balance, transactions, transfers, and goal contributions.
/// </summary>
public sealed class WalletBalanceService(FinTrackDbContext db) : IWalletBalanceService
{
    public async Task<decimal> CalculateBalanceAsync(Wallet wallet, CancellationToken ct = default)
    {
        var income = await db.Transactions.AsNoTracking()
            .Where(x => x.WalletId == wallet.Id && x.Type == TransactionType.Income)
            .SumAsync(x => (decimal?)x.Amount, ct) ?? 0m;

        var expense = await db.Transactions.AsNoTracking()
            .Where(x => x.WalletId == wallet.Id && x.Type == TransactionType.Expense)
            .SumAsync(x => (decimal?)x.Amount, ct) ?? 0m;

        var transferIn = await db.Transfers.AsNoTracking()
            .Where(x => x.ToWalletId == wallet.Id)
            .SumAsync(x => (decimal?)x.Amount, ct) ?? 0m;

        var transferOut = await db.Transfers.AsNoTracking()
            .Where(x => x.FromWalletId == wallet.Id)
            .SumAsync(x => (decimal?)x.Amount, ct) ?? 0m;

        var goalContributions = await db.GoalContributions.AsNoTracking()
            .Where(x => x.WalletId == wallet.Id)
            .SumAsync(x => (decimal?)x.Amount, ct) ?? 0m;

        return wallet.InitialBalance + income - expense + transferIn - transferOut - goalContributions;
    }

    public async Task<WalletBalanceValidationResult> ValidateBalanceChangeAsync(
        Wallet wallet,
        decimal balanceDelta,
        CancellationToken ct = default)
    {
        var currentBalance = await CalculateBalanceAsync(wallet, ct);
        var projectedBalance = currentBalance + balanceDelta;
        return new WalletBalanceValidationResult(projectedBalance >= 0m, currentBalance, projectedBalance);
    }

    public async Task<Dictionary<int, decimal>> GetBalancesAsync(IReadOnlyCollection<Wallet> wallets, CancellationToken ct = default)
    {
        if (wallets.Count == 0)
            return new Dictionary<int, decimal>();

        var walletIds = wallets.Select(w => w.Id).ToArray();

        var income = await db.Transactions.AsNoTracking()
            .Where(x => walletIds.Contains(x.WalletId) && x.Type == TransactionType.Income)
            .GroupBy(x => x.WalletId)
            .Select(g => new { WalletId = g.Key, Total = g.Sum(x => x.Amount) })
            .ToDictionaryAsync(x => x.WalletId, x => x.Total, ct);

        var expense = await db.Transactions.AsNoTracking()
            .Where(x => walletIds.Contains(x.WalletId) && x.Type == TransactionType.Expense)
            .GroupBy(x => x.WalletId)
            .Select(g => new { WalletId = g.Key, Total = g.Sum(x => x.Amount) })
            .ToDictionaryAsync(x => x.WalletId, x => x.Total, ct);

        var transferIn = await db.Transfers.AsNoTracking()
            .Where(x => walletIds.Contains(x.ToWalletId))
            .GroupBy(x => x.ToWalletId)
            .Select(g => new { WalletId = g.Key, Total = g.Sum(x => x.Amount) })
            .ToDictionaryAsync(x => x.WalletId, x => x.Total, ct);

        var transferOut = await db.Transfers.AsNoTracking()
            .Where(x => walletIds.Contains(x.FromWalletId))
            .GroupBy(x => x.FromWalletId)
            .Select(g => new { WalletId = g.Key, Total = g.Sum(x => x.Amount) })
            .ToDictionaryAsync(x => x.WalletId, x => x.Total, ct);

        var goalContributions = await db.GoalContributions.AsNoTracking()
            .Where(x => walletIds.Contains(x.WalletId))
            .GroupBy(x => x.WalletId)
            .Select(g => new { WalletId = g.Key, Total = g.Sum(x => x.Amount) })
            .ToDictionaryAsync(x => x.WalletId, x => x.Total, ct);

        var result = new Dictionary<int, decimal>(wallets.Count);
        foreach (var wallet in wallets)
        {
            result[wallet.Id] = wallet.InitialBalance
                + income.GetValueOrDefault(wallet.Id)
                - expense.GetValueOrDefault(wallet.Id)
                + transferIn.GetValueOrDefault(wallet.Id)
                - transferOut.GetValueOrDefault(wallet.Id)
                - goalContributions.GetValueOrDefault(wallet.Id);
        }

        return result;
    }

    public async Task<Dictionary<int, WalletHistoryCounts>> GetHistoryCountsAsync(CancellationToken ct = default)
    {
        var txCounts = await db.Transactions.AsNoTracking()
            .GroupBy(x => x.WalletId)
            .Select(g => new { WalletId = g.Key, Count = g.Count() })
            .ToDictionaryAsync(x => x.WalletId, x => x.Count, ct);

        var transferFromCounts = await db.Transfers.AsNoTracking()
            .GroupBy(x => x.FromWalletId)
            .Select(g => new { WalletId = g.Key, Count = g.Count() })
            .ToDictionaryAsync(x => x.WalletId, x => x.Count, ct);

        var transferToCounts = await db.Transfers.AsNoTracking()
            .GroupBy(x => x.ToWalletId)
            .Select(g => new { WalletId = g.Key, Count = g.Count() })
            .ToDictionaryAsync(x => x.WalletId, x => x.Count, ct);

        var billCounts = await db.BillReminders.AsNoTracking()
            .GroupBy(x => x.WalletId)
            .Select(g => new { WalletId = g.Key, Count = g.Count() })
            .ToDictionaryAsync(x => x.WalletId, x => x.Count, ct);

        var recurringCounts = await db.RecurringTransactionTemplates.AsNoTracking()
            .GroupBy(x => x.WalletId)
            .Select(g => new { WalletId = g.Key, Count = g.Count() })
            .ToDictionaryAsync(x => x.WalletId, x => x.Count, ct);

        var goalCounts = await db.GoalContributions.AsNoTracking()
            .GroupBy(x => x.WalletId)
            .Select(g => new { WalletId = g.Key, Count = g.Count() })
            .ToDictionaryAsync(x => x.WalletId, x => x.Count, ct);

        var allIds = txCounts.Keys
            .Concat(transferFromCounts.Keys)
            .Concat(transferToCounts.Keys)
            .Concat(billCounts.Keys)
            .Concat(recurringCounts.Keys)
            .Concat(goalCounts.Keys)
            .Distinct();

        var result = new Dictionary<int, WalletHistoryCounts>();
        foreach (var id in allIds)
        {
            result[id] = new WalletHistoryCounts(
                txCounts.GetValueOrDefault(id),
                transferFromCounts.GetValueOrDefault(id) + transferToCounts.GetValueOrDefault(id),
                billCounts.GetValueOrDefault(id),
                recurringCounts.GetValueOrDefault(id),
                goalCounts.GetValueOrDefault(id));
        }

        return result;
    }
}
