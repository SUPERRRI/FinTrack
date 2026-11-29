namespace FinTrack.Web.ViewModels;

public sealed class DashboardViewModel
{
    public string DisplayName { get; init; } = "Pengguna FinTrack";
    public string Email { get; init; } = string.Empty;
    public string? AvatarUrl { get; init; }
    public string PreferredTheme { get; init; } = "light";
    public string CurrencyFormat { get; init; } = "space";
    public bool DatabaseConnected { get; init; }
    public int ActiveWalletCount { get; set; }
    public decimal TotalBalance { get; set; }
    public decimal CurrentIncome { get; set; }
    public decimal CurrentExpense { get; set; }
    public decimal TotalBudget { get; set; }
    public decimal BudgetSpent { get; set; }
    public decimal BudgetRemaining { get; set; }
    public int UnreadNotificationCount { get; set; }
    public ComparisonViewModel IncomeComparison { get; set; } = new();
    public ComparisonViewModel ExpenseComparison { get; set; } = new();
    public List<CashflowPointViewModel> Cashflow { get; set; } = [];
    public List<ExpenseCategoryViewModel> ExpenseCategories { get; set; } = [];
    public List<RecentTransactionViewModel> RecentTransactions { get; set; } = [];
    public List<UpcomingBillViewModel> UpcomingBills { get; set; } = [];
    public List<DashboardNotificationViewModel> Notifications { get; set; } = [];
    public SavingsGoalSummaryViewModel? FeaturedGoal { get; set; }
}

public sealed class ComparisonViewModel
{
    public string Label { get; init; } = "Belum ada data bulan lalu";
    public string CssClass { get; init; } = "neutral";
    public string IconClass { get; init; } = "bi-dash";
}
public sealed class CashflowPointViewModel
{
    public string MonthLabel { get; init; } = string.Empty;
    public string MonthKey { get; init; } = string.Empty;
    public decimal Income { get; init; }
    public decimal Expense { get; init; }
}
public sealed class ExpenseCategoryViewModel
{
    public string Name { get; init; } = string.Empty;
    public decimal Amount { get; init; }
    public decimal Percentage { get; init; }
    public string Color { get; init; } = "#7168ec";
}
public sealed class RecentTransactionViewModel
{
    public string Name { get; init; } = string.Empty;
    public string Note { get; init; } = string.Empty;
    public string CategoryName { get; init; } = string.Empty;
    public string WalletName { get; init; } = string.Empty;
    public decimal Amount { get; init; }
    public DateOnly TransactionDate { get; init; }
    public bool IsIncome { get; init; }
    public string IconClass { get; init; } = "bi-arrow-left-right";
    public string IconTheme { get; init; } = "other";
}
public sealed class UpcomingBillViewModel
{
    public string Name { get; init; } = string.Empty;
    public decimal Amount { get; init; }
    public DateOnly DueDate { get; init; }
    public string DueLabel { get; init; } = string.Empty;
    public bool IsOverdue { get; init; }
}
public sealed class SavingsGoalSummaryViewModel
{
    public string Name { get; init; } = string.Empty;
    public decimal SavedAmount { get; init; }
    public decimal TargetAmount { get; init; }
    public decimal ProgressPercentage { get; init; }
    public bool IsCompleted { get; init; }
    public DateOnly? TargetDate { get; init; }
}
public sealed class DashboardNotificationViewModel
{
    public int Id { get; init; }
    public string Title { get; init; } = string.Empty;
    public string Message { get; init; } = string.Empty;
    public DateTime CreatedAtUtc { get; init; }
    public bool IsRead { get; init; }
}
