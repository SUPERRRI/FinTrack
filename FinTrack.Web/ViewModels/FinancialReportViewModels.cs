using FinTrack.Web.Models;

namespace FinTrack.Web.ViewModels;

public sealed class FinancialReportViewModel
{
    public string DisplayName { get; set; } = "Pengguna FinTrack";
    public string PreferredTheme { get; set; } = "light";
    public string CurrencyFormat { get; set; } = "space";
    public string? AvatarUrl { get; set; }
    public int UnreadNotificationCount { get; set; }
    public DateOnly DateFrom { get; set; }
    public DateOnly DateTo { get; set; }
    public string Preset { get; set; } = "month";
    public int? WalletId { get; set; }
    public List<ReportWalletOption> Wallets { get; set; } = [];
    public decimal Income { get; set; }
    public decimal Expense { get; set; }
    public decimal NetCashFlow => Income - Expense;
    public decimal TotalBalance { get; set; }
    public int TransactionCount { get; set; }
    public bool IsTransactionListTruncated { get; set; }
    public List<ReportMonthRow> MonthlyCashFlow { get; set; } = [];
    public List<ReportCategoryRow> ExpenseCategories { get; set; } = [];
    public List<ReportTransactionRow> Transactions { get; set; } = [];
    public List<ReportWalletBalanceRow> WalletBalances { get; set; } = [];
    public List<ReportMonthRow> TrendCashFlow { get; set; } = [];
    public List<ReportBudgetRow> Budgets { get; set; } = [];
    public string BudgetMonthLabel { get; set; } = "";
    public decimal PreviousIncome { get; set; }
    public decimal PreviousExpense { get; set; }
}

public sealed class ReportWalletOption
{
    public int Id { get; set; }
    public string Name { get; set; } = "";
}

public sealed class ReportMonthRow
{
    public string Label { get; set; } = "";
    public decimal Income { get; set; }
    public decimal Expense { get; set; }
}

public sealed class ReportCategoryRow
{
    public string Name { get; set; } = "";
    public string? Icon { get; set; }
    public string? Color { get; set; }
    public decimal Amount { get; set; }
    public int Count { get; set; }
    public decimal Percentage { get; set; }
}

public sealed class ReportTransactionRow
{
    public DateOnly Date { get; set; }
    public string Name { get; set; } = "";
    public string? Note { get; set; }
    public string Category { get; set; } = "";
    public string Wallet { get; set; } = "";
    public TransactionType Type { get; set; }
    public decimal Amount { get; set; }
}

public sealed class ReportBudgetRow
{
    public string Category { get; set; } = "";
    public decimal LimitAmount { get; set; }
    public decimal SpentAmount { get; set; }
    public decimal RemainingAmount => LimitAmount - SpentAmount;
    public decimal PercentUsed => LimitAmount > 0 ? Math.Round(SpentAmount / LimitAmount * 100m, 1) : 0m;
}

public sealed class ReportWalletBalanceRow
{
    public string Name { get; set; } = "";
    public WalletType Type { get; set; }
    public decimal Balance { get; set; }
}
