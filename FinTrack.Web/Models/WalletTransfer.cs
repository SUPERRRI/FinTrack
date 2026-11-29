using System.ComponentModel.DataAnnotations;

namespace FinTrack.Web.Models;

public sealed class WalletTransfer : UserOwnedEntity
{
    public int FromWalletId { get; set; }
    public int ToWalletId { get; set; }
    public decimal Amount { get; set; }
    public DateOnly TransferDate { get; set; }

    [MaxLength(500)]
    public string? Note { get; set; }

    public Wallet FromWallet { get; set; } = null!;
    public Wallet ToWallet { get; set; } = null!;
}
