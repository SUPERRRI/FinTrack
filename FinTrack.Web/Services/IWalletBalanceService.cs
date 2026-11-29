using FinTrack.Web.Models;

namespace FinTrack.Web.Services;

public sealed record WalletHistoryCounts(
    int Transactions,
    int Transfers,
    int Bills,
    int RecurringTemplates,
    int GoalContributions)
{
    public bool HasAny => Transactions + Transfers + Bills + RecurringTemplates + GoalContributions > 0;
}

public sealed record WalletBalanceValidationResult(
    bool IsValid,
    decimal CurrentBalance,
    decimal ProjectedBalance);

/// <summary>
/// Provides consistent server-side wallet balance calculations and history aggregations.
/// </summary>
public interface IWalletBalanceService
{
    Task<decimal> CalculateBalanceAsync(Wallet wallet, CancellationToken ct = default);
    Task<WalletBalanceValidationResult> ValidateBalanceChangeAsync(Wallet wallet, decimal balanceDelta, CancellationToken ct = default);
    Task<Dictionary<int, decimal>> GetBalancesAsync(IReadOnlyCollection<Wallet> wallets, CancellationToken ct = default);
    Task<Dictionary<int, WalletHistoryCounts>> GetHistoryCountsAsync(CancellationToken ct = default);
}
