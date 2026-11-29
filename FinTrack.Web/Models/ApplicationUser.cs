using System.ComponentModel.DataAnnotations;
using Microsoft.AspNetCore.Identity;

namespace FinTrack.Web.Models;

public sealed class ApplicationUser : IdentityUser
{
    [MaxLength(100)]
    public string DisplayName { get; set; } = string.Empty;

    [MaxLength(500)]
    public string? AvatarPath { get; set; }

    [MaxLength(20)]
    public string PreferredTheme { get; set; } = "light";

    [MaxLength(20)]
    public string CurrencyFormat { get; set; } = "space";

    public bool ReduceMotion { get; set; }
    public bool NotifyBills { get; set; } = true;
    public bool NotifyBudgets { get; set; } = true;
    public bool MonthlySummary { get; set; }
    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
}
