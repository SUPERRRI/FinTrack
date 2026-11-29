using System.ComponentModel.DataAnnotations;
using FinTrack.Web.Models;

namespace FinTrack.Web.ViewModels;

public sealed class TransactionsIndexViewModel
{
    public string DisplayName { get; init; } = "Pengguna FinTrack";
    public string Email { get; init; } = string.Empty;
    public string? AvatarUrl { get; init; }
    public string PreferredTheme { get; init; } = "light";
    public string CurrencyFormat { get; init; } = "space";
    public bool DatabaseConnected { get; set; }
    public int UnreadNotificationCount { get; set; }

    public string? Search { get; set; }
    public string? TypeFilter { get; set; }
    public int? CategoryFilter { get; set; }
    public int? WalletFilter { get; set; }
    public DateOnly? DateFrom { get; set; }
    public DateOnly? DateTo { get; set; }
    public int Page { get; set; } = 1;
    public int PageSize { get; set; } = 10;
    public int TotalPages { get; set; } = 1;
    public int TotalCount { get; set; }

    public decimal FilteredIncome { get; set; }
    public decimal FilteredExpense { get; set; }
    public decimal NetAmount => FilteredIncome - FilteredExpense;

    public List<TransactionRowViewModel> Transactions { get; set; } = [];
    public List<CategoryOptionViewModel> Categories { get; set; } = [];
    public List<CategoryOptionViewModel> TransactionCategories { get; set; } = [];
    public List<WalletOptionViewModel> Wallets { get; set; } = [];
    public List<CategoryRowViewModel> CategoryRows { get; set; } = [];

    public TransactionFormInput TransactionForm { get; set; } = new()
    {
        Type = TransactionType.Expense,
        TransactionDate = DateOnly.FromDateTime(DateTime.Today)
    };
    public CategoryFormInput CategoryForm { get; set; } = new()
    {
        Type = CategoryType.Expense
    };
    public string? OpenModal { get; set; }
}

public sealed class TransactionRowViewModel
{
    public int Id { get; init; }
    public string Name { get; init; } = string.Empty;
    public string? Note { get; init; }
    public string CategoryName { get; init; } = string.Empty;
    public string? CategoryIcon { get; init; }
    public string? CategoryColor { get; init; }
    public string WalletName { get; init; } = string.Empty;
    public int WalletId { get; init; }
    public int CategoryId { get; init; }
    public TransactionType Type { get; init; }
    public decimal Amount { get; init; }
    public DateOnly TransactionDate { get; init; }
    public bool IsLinkedToBill { get; init; }
}

public class CategoryOptionViewModel
{
    public int Id { get; init; }
    public string Name { get; init; } = string.Empty;
    public CategoryType Type { get; init; }
    public string? Icon { get; init; }
    public string? Color { get; init; }
    public bool IsDefault { get; init; }
}

public sealed class CategoryRowViewModel : CategoryOptionViewModel
{
    public int TransactionCount { get; init; }
    public int BudgetCount { get; init; }
    public int RecurringCount { get; init; }
    public bool IsInUse => TransactionCount + BudgetCount + RecurringCount > 0;
}

public sealed class WalletOptionViewModel
{
    public int Id { get; init; }
    public string Name { get; init; } = string.Empty;
    public bool IsArchived { get; init; }
}

public sealed class TransactionFormInput
{
    public int? Id { get; set; }

    [EnumDataType(typeof(TransactionType), ErrorMessage = "Pilih jenis transaksi yang valid.")]
    public TransactionType Type { get; set; } = TransactionType.Expense;

    [Range(1, int.MaxValue, ErrorMessage = "Pilih rekening atau dompet.")]
    public int WalletId { get; set; }

    [Range(1, int.MaxValue, ErrorMessage = "Pilih kategori transaksi.")]
    public int CategoryId { get; set; }

    [Required(ErrorMessage = "Nama transaksi wajib diisi.")]
    [StringLength(160, MinimumLength = 2, ErrorMessage = "Nama transaksi harus terdiri dari 2–160 karakter.")]
    public string Name { get; set; } = string.Empty;

    [StringLength(500, ErrorMessage = "Catatan maksimal 500 karakter.")]
    public string? Note { get; set; }

    [Range(typeof(decimal), "1", "9999999999999999.99",
        ParseLimitsInInvariantCulture = true,
        ConvertValueInInvariantCulture = true,
        ErrorMessage = "Nominal harus minimal Rp1 dan tidak melebihi batas.")]
    public decimal Amount { get; set; }

    [DataType(DataType.Date)]
    public DateOnly TransactionDate { get; set; } = DateOnly.FromDateTime(DateTime.Today);
}

public sealed class CategoryFormInput
{
    public int? Id { get; set; }

    [Required(ErrorMessage = "Nama kategori wajib diisi.")]
    [StringLength(100, MinimumLength = 2, ErrorMessage = "Nama kategori harus terdiri dari 2–100 karakter.")]
    public string Name { get; set; } = string.Empty;

    [EnumDataType(typeof(CategoryType), ErrorMessage = "Pilih jenis kategori yang valid.")]
    public CategoryType Type { get; set; } = CategoryType.Expense;

    [RegularExpression(@"^$|^bi-[a-z0-9-]{2,38}$", ErrorMessage = "Ikon harus menggunakan nama Bootstrap Icons, contoh bi-cart.")]
    public string? Icon { get; set; }

    [RegularExpression(@"^$|^#[0-9a-fA-F]{6}$", ErrorMessage = "Warna harus berupa kode hex, contoh #4F46E5.")]
    public string? Color { get; set; }
}
