using System.ComponentModel.DataAnnotations;
using FinTrack.Web.Models;

namespace FinTrack.Web.ViewModels;

public sealed class WalletsIndexViewModel
{
    public string DisplayName { get; init; } = "Pengguna FinTrack";
    public string Email { get; init; } = string.Empty;
    public string? AvatarUrl { get; init; }
    public string PreferredTheme { get; init; } = "light";
    public string CurrencyFormat { get; init; } = "space";
    public bool DatabaseConnected { get; set; }
    public int UnreadNotificationCount { get; set; }
    public int ActiveWalletCount { get; set; }
    public decimal TotalBalance { get; set; }
    public decimal MonthlyTransferTotal { get; set; }
    public int MonthlyTransferCount { get; set; }
    public List<WalletCardViewModel> ActiveWallets { get; set; } = [];
    public List<WalletCardViewModel> ArchivedWallets { get; set; } = [];
    public List<WalletTransferRowViewModel> Transfers { get; set; } = [];
    public List<WalletSelectOptionViewModel> TransferWalletOptions { get; set; } = [];
    public WalletFormInput WalletForm { get; set; } = new();
    public TransferFormInput TransferForm { get; set; } = new()
    {
        TransferDate = DateOnly.FromDateTime(DateTime.Today)
    };
    public string? OpenModal { get; set; }
}

public sealed class WalletCardViewModel
{
    public int Id { get; init; }
    public string Name { get; init; } = string.Empty;
    public WalletType Type { get; init; }
    public string TypeLabel { get; init; } = string.Empty;
    public string TypeDetail { get; init; } = string.Empty;
    public string IconClass { get; init; } = "bi-wallet2";
    public string CardClass { get; init; } = "wallet-card--other";
    public decimal InitialBalance { get; init; }
    public decimal CurrentBalance { get; init; }
    public string? ProviderName { get; init; }
    public string? LastFourDigits { get; init; }
    public string? Notes { get; init; }
    public bool IsArchived { get; init; }
    public bool HasHistory { get; init; }
    public int TransactionCount { get; init; }
    public int TransferCount { get; init; }
    public int BillCount { get; init; }
    public int RecurringCount { get; init; }
    public bool CanDeletePermanently => !HasHistory;
}

public sealed class WalletTransferRowViewModel
{
    public int Id { get; init; }
    public string Note { get; init; } = string.Empty;
    public string FromWalletName { get; init; } = string.Empty;
    public string ToWalletName { get; init; } = string.Empty;
    public decimal Amount { get; init; }
    public DateOnly TransferDate { get; init; }
}

public sealed class WalletSelectOptionViewModel
{
    public int Id { get; init; }
    public string Name { get; init; } = string.Empty;
    public decimal CurrentBalance { get; init; }
}

public sealed class WalletFormInput
{
    public int? Id { get; set; }

    [Required(ErrorMessage = "Nama rekening wajib diisi.")]
    [StringLength(100, MinimumLength = 2, ErrorMessage = "Nama rekening harus terdiri dari 2–100 karakter.")]
    public string Name { get; set; } = string.Empty;

    [EnumDataType(typeof(WalletType), ErrorMessage = "Pilih jenis rekening yang valid.")]
    public WalletType Type { get; set; } = WalletType.BankAccount;

    [Range(typeof(decimal), "0", "9999999999999999.99",
        ParseLimitsInInvariantCulture = true,
        ConvertValueInInvariantCulture = true,
        ErrorMessage = "Saldo awal tidak boleh negatif atau melebihi batas.")]
    public decimal InitialBalance { get; set; }

    [StringLength(100, ErrorMessage = "Nama bank/provider maksimal 100 karakter.")]
    public string? ProviderName { get; set; }

    [RegularExpression(@"^\d{0,4}$", ErrorMessage = "Masukkan maksimal 4 digit angka.")]
    public string? LastFourDigits { get; set; }

    [StringLength(500, ErrorMessage = "Catatan maksimal 500 karakter.")]
    public string? Notes { get; set; }
}

public sealed class TransferFormInput
{
    [Range(1, int.MaxValue, ErrorMessage = "Pilih rekening asal.")]
    public int FromWalletId { get; set; }

    [Range(1, int.MaxValue, ErrorMessage = "Pilih rekening tujuan.")]
    public int ToWalletId { get; set; }

    [Range(typeof(decimal), "0.01", "9999999999999999.99",
        ParseLimitsInInvariantCulture = true,
        ConvertValueInInvariantCulture = true,
        ErrorMessage = "Nominal transfer harus lebih besar dari nol.")]
    public decimal Amount { get; set; }

    [DataType(DataType.Date)]
    public DateOnly TransferDate { get; set; } = DateOnly.FromDateTime(DateTime.Today);

    [StringLength(500, ErrorMessage = "Keterangan maksimal 500 karakter.")]
    public string? Note { get; set; }
}
