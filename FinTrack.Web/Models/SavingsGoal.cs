using System.ComponentModel.DataAnnotations;

namespace FinTrack.Web.Models;

public sealed class SavingsGoal : UserOwnedEntity
{
    [Required, MaxLength(120)]
    public string Name { get; set; } = string.Empty;

    [MaxLength(60)]
    public string? GoalType { get; set; }

    public decimal TargetAmount { get; set; }
    public DateOnly? TargetDate { get; set; }

    [MaxLength(500)]
    public string? Notes { get; set; }

    public bool IsArchived { get; set; }
    public ICollection<GoalContribution> Contributions { get; set; } = new List<GoalContribution>();
}
