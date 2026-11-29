using System.ComponentModel.DataAnnotations;

namespace FinTrack.Web.Models;

public sealed class BillReminder : UserOwnedEntity
{
    [Required, MaxLength(160)]
    public string Name { get; set; } = string.Empty;

    [MaxLength(100)]
    public string? CategoryName { get; set; }

    public int WalletId { get; set; }
    public decimal Amount { get; set; }
    public DateOnly DueDate { get; set; }
    public int ReminderDaysBefore { get; set; } = 3;
    public bool IsReminderEnabled { get; set; } = true;
    public BillStatus Status { get; set; } = BillStatus.Pending;
    public DateTime? PaidAtUtc { get; set; }
    public int? LinkedTransactionId { get; set; }
    public bool IsRecurring { get; set; }
    public RecurrenceFrequency? RecurrenceFrequency { get; set; }
    public DateOnly? RecurrenceEndDate { get; set; }
    public Guid? RecurrenceGroupId { get; set; }
    public bool IsArchived { get; set; }

    [MaxLength(500)]
    public string? Note { get; set; }

    public Wallet Wallet { get; set; } = null!;
}
