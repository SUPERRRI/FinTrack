using System.ComponentModel.DataAnnotations;

namespace FinTrack.Web.Models;

public sealed class GoalContribution : UserOwnedEntity
{
    public int SavingsGoalId { get; set; }
    public int WalletId { get; set; }
    public decimal Amount { get; set; }
    public DateOnly ContributionDate { get; set; }

    [MaxLength(300)]
    public string? Note { get; set; }

    public SavingsGoal SavingsGoal { get; set; } = null!;
    public Wallet Wallet { get; set; } = null!;
}
