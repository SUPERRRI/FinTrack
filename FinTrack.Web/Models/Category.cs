using System.ComponentModel.DataAnnotations;

namespace FinTrack.Web.Models;

public sealed class Category : UserOwnedEntity
{
    [Required, MaxLength(100)]
    public string Name { get; set; } = string.Empty;

    public CategoryType Type { get; set; }

    [MaxLength(40)]
    public string? Icon { get; set; }

    [MaxLength(20)]
    public string? Color { get; set; }

    public bool IsDefault { get; set; }
    public ICollection<FinancialTransaction> Transactions { get; set; } = new List<FinancialTransaction>();
    public ICollection<Budget> Budgets { get; set; } = new List<Budget>();
}
