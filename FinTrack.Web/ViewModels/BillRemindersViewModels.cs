using System.ComponentModel.DataAnnotations;
using FinTrack.Web.Models;

namespace FinTrack.Web.ViewModels;

public sealed class BillRemindersIndexViewModel
{
    public string DisplayName { get; set; } = "Pengguna FinTrack";
    public string PreferredTheme { get; set; } = "light";
    public string CurrencyFormat { get; set; } = "space";
    public string? AvatarUrl { get; set; }
    public int UnreadNotificationCount { get; set; }
    public List<BillReminderRowViewModel> Bills { get; set; } = [];
    public List<BillReminderRowViewModel> ArchivedBills { get; set; } = [];
    public List<BillWalletOptionViewModel> Wallets { get; set; } = [];
    public BillReminderFormInput BillForm { get; set; } = new();
    public string? OpenModal { get; set; }
    public int PendingCount => Bills.Count(x => x.Status == BillStatus.Pending);
    public decimal PendingTotal => Bills.Where(x => x.Status == BillStatus.Pending).Sum(x => x.Amount);
    public int OverdueCount => Bills.Count(x => x.Status == BillStatus.Pending && x.DueDate < DateOnly.FromDateTime(DateTime.Today));
}

public sealed class BillReminderRowViewModel
{
    public int Id { get; init; }
    public string Name { get; init; } = string.Empty;
    public string? CategoryName { get; init; }
    public string WalletName { get; init; } = string.Empty;
    public int WalletId { get; init; }
    public decimal Amount { get; init; }
    public DateOnly DueDate { get; init; }
    public int ReminderDaysBefore { get; init; }
    public bool IsReminderEnabled { get; init; }
    public BillStatus Status { get; init; }
    public DateTime? PaidAtUtc { get; init; }
    public string? Note { get; init; }
    public bool IsRecurring { get; init; }
    public RecurrenceFrequency? RecurrenceFrequency { get; init; }
    public DateOnly? RecurrenceEndDate { get; init; }
    public bool IsArchived { get; init; }
    public bool IsOverdue => Status == BillStatus.Pending && DueDate < DateOnly.FromDateTime(DateTime.Today);
}

public sealed class BillWalletOptionViewModel
{
    public int Id { get; init; }
    public string Name { get; init; } = string.Empty;
    public decimal Balance { get; init; }
}

public sealed class BillReminderFormInput
{
    public int? Id { get; set; }
    [Required, StringLength(160, MinimumLength = 2)] public string Name { get; set; } = string.Empty;
    [StringLength(100)] public string? CategoryName { get; set; }
    [Range(1, int.MaxValue)] public int WalletId { get; set; }
    [Range(typeof(decimal), "0.01", "9999999999999999.99", ParseLimitsInInvariantCulture = true, ConvertValueInInvariantCulture = true)] public decimal Amount { get; set; }
    public DateOnly DueDate { get; set; } = DateOnly.FromDateTime(DateTime.Today);
    [Range(0, 30)] public int ReminderDaysBefore { get; set; } = 3;
    public bool IsReminderEnabled { get; set; } = true;
    public bool IsRecurring { get; set; }
    public RecurrenceFrequency? RecurrenceFrequency { get; set; }
    public DateOnly? RecurrenceEndDate { get; set; }
    [StringLength(500)] public string? Note { get; set; }
}
