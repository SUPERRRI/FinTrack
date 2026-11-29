namespace FinTrack.Web.ViewModels;

public sealed class HelpIndexViewModel
{
    public string DisplayName { get; set; } = "Pengguna FinTrack";
    public string PreferredTheme { get; set; } = "light";
    public string? AvatarUrl { get; set; }
    public int UnreadNotificationCount { get; set; }
    public string WhatsAppNumber { get; set; } = "6281234567890";
    public string TelegramUsername { get; set; } = "fintrack_support";
}
