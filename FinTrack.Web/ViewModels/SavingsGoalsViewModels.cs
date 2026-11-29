
using System.ComponentModel.DataAnnotations;

namespace FinTrack.Web.ViewModels;

public sealed class SavingsGoalsIndexViewModel
{
    public string DisplayName { get; set; } = "Pengguna FinTrack";
    public string PreferredTheme { get; set; } = "light";
    public string CurrencyFormat { get; set; } = "space";
    public string? AvatarUrl { get; set; }
    public int UnreadNotificationCount { get; set; }
    public decimal TotalTarget { get; set; }
    public decimal TotalSaved { get; set; }
    public int ActiveCount { get; set; }

    public List<SavingsGoalRowViewModel> Goals { get; set; } = [];
    public List<SavingsGoalRowViewModel> ArchivedGoals { get; set; } = [];
    public List<SavingsWalletOptionViewModel> Wallets { get; set; } = [];

    // Riwayat kontribusi tabungan
    public List<GoalContributionRowViewModel> Contributions { get; set; } = [];

    public SavingsGoalFormInput GoalForm { get; set; } = new();
    public GoalContributionFormInput ContributionForm { get; set; } = new();
    public string? OpenModal { get; set; }
}

public sealed class SavingsGoalRowViewModel
{
    public int Id { get; init; }
    public string Name { get; init; } = "";
    public string? GoalType { get; init; }
    public decimal TargetAmount { get; init; }
    public decimal SavedAmount { get; init; }

    public decimal Remaining => Math.Max(0, TargetAmount - SavedAmount);

    public decimal Progress => TargetAmount <= 0
        ? 0
        : SavedAmount / TargetAmount * 100m;

    public decimal ProgressWidth => Math.Clamp(Progress, 0, 100);

    public DateOnly? TargetDate { get; init; }
    public string? Notes { get; init; }
    public bool IsArchived { get; init; }

    public bool IsCompleted => SavedAmount >= TargetAmount;
}

public sealed class SavingsWalletOptionViewModel
{
    public int Id { get; init; }
    public string Name { get; init; } = "";
    public decimal Balance { get; init; }
}

// Data untuk menampilkan setiap riwayat setoran
public sealed class GoalContributionRowViewModel
{
    public int Id { get; init; }

    public int SavingsGoalId { get; init; }

    public string WalletName { get; init; } = "";

    public decimal Amount { get; init; }

    public DateOnly ContributionDate { get; init; }

    public string? Note { get; init; }

    public DateTime CreatedAtUtc { get; init; }
}

public sealed class SavingsGoalFormInput
{
    public int? Id { get; set; }

    [Required, StringLength(120, MinimumLength = 2)]
    public string Name { get; set; } = "";

    [StringLength(60)]
    public string? GoalType { get; set; }

    [Range(typeof(decimal), "1", "9999999999999999.99",
        ParseLimitsInInvariantCulture = true,
        ConvertValueInInvariantCulture = true)]
    public decimal TargetAmount { get; set; }

    public DateOnly? TargetDate { get; set; }

    [StringLength(500)]
    public string? Notes { get; set; }
}

public sealed class GoalContributionFormInput
{
    [Range(1, int.MaxValue)]
    public int SavingsGoalId { get; set; }

    [Range(1, int.MaxValue)]
    public int WalletId { get; set; }

    [Range(typeof(decimal), "0.01", "9999999999999999.99",
        ParseLimitsInInvariantCulture = true,
        ConvertValueInInvariantCulture = true)]
    public decimal Amount { get; set; }

    public DateOnly ContributionDate { get; set; }
        = DateOnly.FromDateTime(DateTime.Today);

    [StringLength(300)]
    public string? Note { get; set; }
}
