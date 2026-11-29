using System.ComponentModel.DataAnnotations;

namespace FinTrack.Web.ViewModels;

public sealed class BudgetsIndexViewModel
{
    public string DisplayName { get; init; } = "Pengguna FinTrack";
    public string? AvatarUrl { get; init; }
    public string PreferredTheme { get; init; } = "light";
    public string CurrencyFormat { get; init; } = "space";
    public bool DatabaseConnected { get; set; }
    public int UnreadNotificationCount { get; set; }

    public int SelectedMonth { get; set; }
    public int SelectedYear { get; set; }
    public decimal TotalLimit { get; set; }
    public decimal TotalSpent { get; set; }
    public decimal RemainingAmount => TotalLimit - TotalSpent;
    public int BudgetCount { get; set; }
    public int OverBudgetCount { get; set; }
    public int NearLimitCount { get; set; }

    public List<BudgetRowViewModel> Budgets { get; set; } = [];
    public List<BudgetCategoryOptionViewModel> Categories { get; set; } = [];
    public BudgetFormInput BudgetForm { get; set; } = new();
    public string? OpenModal { get; set; }
}

public sealed class BudgetRowViewModel
{
    public int Id { get; init; }
    public int CategoryId { get; init; }
    public string CategoryName { get; init; } = string.Empty;
    public string? CategoryIcon { get; init; }
    public string? CategoryColor { get; init; }
    public decimal LimitAmount { get; init; }
    public decimal SpentAmount { get; init; }
    public decimal RemainingAmount => LimitAmount - SpentAmount;
    public decimal ProgressPercentage => LimitAmount <= 0 ? 0 : SpentAmount / LimitAmount * 100m;
    public decimal ProgressBarWidth => Math.Clamp(ProgressPercentage, 0m, 100m);
    public bool IsOverBudget => SpentAmount > LimitAmount;
    public bool IsNearLimit => !IsOverBudget && ProgressPercentage >= 80m;
    public string StatusLabel => IsOverBudget ? "Melebihi batas" : IsNearLimit ? "Hampir habis" : "Terkendali";
    public string StatusClass => IsOverBudget ? "danger" : IsNearLimit ? "warning" : "success";
    public string? Note { get; init; }
}

public sealed class BudgetCategoryOptionViewModel
{
    public int Id { get; init; }
    public string Name { get; init; } = string.Empty;
    public string? Icon { get; init; }
    public string? Color { get; init; }
}

public sealed class BudgetFormInput
{
    public int? Id { get; set; }

    [Range(1, int.MaxValue, ErrorMessage = "Pilih kategori pengeluaran.")]
    public int CategoryId { get; set; }

    [Range(2000, 2100, ErrorMessage = "Tahun anggaran harus antara 2000–2100.")]
    public int Year { get; set; } = DateTime.Today.Year;

    [Range(1, 12, ErrorMessage = "Pilih bulan yang valid.")]
    public int Month { get; set; } = DateTime.Today.Month;

    [Range(typeof(decimal), "1", "9999999999999999.99",
        ParseLimitsInInvariantCulture = true,
        ConvertValueInInvariantCulture = true,
        ErrorMessage = "Nominal anggaran minimal Rp1 dan tidak melebihi batas.")]
    public decimal LimitAmount { get; set; }

    [StringLength(500, ErrorMessage = "Catatan maksimal 500 karakter.")]
    public string? Note { get; set; }
}
