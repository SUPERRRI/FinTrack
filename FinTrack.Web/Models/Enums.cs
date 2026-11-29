namespace FinTrack.Web.Models;

public enum WalletType { Cash, BankAccount, EWallet, Other }
public enum CategoryType { Income, Expense, Bill }
public enum TransactionType { Income, Expense }
public enum BillStatus { Pending, Paid, Cancelled }
public enum RecurrenceFrequency { Daily, Weekly, Monthly, Yearly }
public enum NotificationType { BillReminder, BudgetWarning, MonthlySummary, General }
