using System.ComponentModel.DataAnnotations;

namespace FinTrack.Web.Models;

/// <summary>Base class for rows that belong to exactly one authenticated user.</summary>
public abstract class UserOwnedEntity
{
    public int Id { get; set; }

    [Required, MaxLength(450)]
    public string UserId { get; set; } = string.Empty;

    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
}
