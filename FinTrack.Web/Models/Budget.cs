using System.ComponentModel.DataAnnotations;

namespace FinTrack.Web.Models;

public sealed class Budget : UserOwnedEntity
{
    public int CategoryId { get; set; }
    public int Year { get; set; }
    public int Month { get; set; }
    public decimal LimitAmount { get; set; }

    [MaxLength(500)]
    public string? Note { get; set; }

    public Category Category { get; set; } = null!;
}
