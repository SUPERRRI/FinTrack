using System.ComponentModel.DataAnnotations;

namespace FinTrack.Web.Models;

public sealed class RecurringTransactionTemplate : UserOwnedEntity
{
    [Required, MaxLength(160)]
    public string Name { get; set; } = string.Empty;

    public TransactionType Type { get; set; }
    public int WalletId { get; set; }
    public int CategoryId { get; set; }
    public decimal Amount { get; set; }
    public RecurrenceFrequency Frequency { get; set; }
    public DateOnly StartDate { get; set; }
    public DateOnly? EndDate { get; set; }
    public DateOnly NextRunDate { get; set; }
    public bool IsActive { get; set; } = true;

    [MaxLength(500)]
    public string? Note { get; set; }

    public Wallet Wallet { get; set; } = null!;
    public Category Category { get; set; } = null!;
}
