using System.ComponentModel.DataAnnotations;

namespace FinTrack.Web.Models;

public sealed class FinancialTransaction : UserOwnedEntity
{
    public TransactionType Type { get; set; }
    public int WalletId { get; set; }
    public int CategoryId { get; set; }

    [Required, MaxLength(160)]
    public string Name { get; set; } = string.Empty;

    [MaxLength(500)]
    public string? Note { get; set; }

    public decimal Amount { get; set; }
    public DateOnly TransactionDate { get; set; }

    // Optional reference used when a bill is marked as paid. The relation is managed by the bill service.
    public int? BillReminderId { get; set; }

    public Wallet Wallet { get; set; } = null!;
    public Category Category { get; set; } = null!;
}
