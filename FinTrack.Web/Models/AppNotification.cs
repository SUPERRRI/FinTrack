using System.ComponentModel.DataAnnotations;

namespace FinTrack.Web.Models;

public sealed class AppNotification : UserOwnedEntity
{
    [Required, MaxLength(140)]
    public string Title { get; set; } = string.Empty;

    [Required, MaxLength(600)]
    public string Message { get; set; } = string.Empty;

    public NotificationType Type { get; set; }
    public DateTime? ReadAtUtc { get; set; }

    [MaxLength(60)]
    public string? RelatedEntityType { get; set; }

    public int? RelatedEntityId { get; set; }
}
