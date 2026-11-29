using System.ComponentModel.DataAnnotations;

namespace FinTrack.Web.Models;

public sealed class Wallet : UserOwnedEntity
{
    [Required, MaxLength(100)]
    public string Name { get; set; } = string.Empty;

    public WalletType Type { get; set; }
    public decimal InitialBalance { get; set; }

    [MaxLength(100)]
    public string? ProviderName { get; set; }

    [MaxLength(4)]
    public string? LastFourDigits { get; set; }

    [MaxLength(500)]
    public string? Notes { get; set; }

    public bool IsArchived { get; set; }
    public ICollection<FinancialTransaction> Transactions { get; set; } = new List<FinancialTransaction>();
    public ICollection<WalletTransfer> TransfersFrom { get; set; } = new List<WalletTransfer>();
    public ICollection<WalletTransfer> TransfersTo { get; set; } = new List<WalletTransfer>();
}
