using FinTrack.Web.Models;

namespace FinTrack.Web.Services;

/// <summary>
/// Shared helpers for normalizing user display attributes and preferences across controllers.
/// </summary>
public static class UserDisplayHelper
{
    public static string GetDisplayName(ApplicationUser user)
        => string.IsNullOrWhiteSpace(user.DisplayName)
            ? (user.Email ?? user.UserName ?? "Pengguna FinTrack")
            : user.DisplayName;

    public static string NormalizeTheme(string? value)
        => string.Equals(value, "dark", StringComparison.OrdinalIgnoreCase) ? "dark" : "light";

    public static string NormalizeCurrencyFormat(string? value)
        => value is "compact" or "suffix" ? value : "space";

    public static string? GetSafeAvatarUrl(string? value)
    {
        if (string.IsNullOrWhiteSpace(value)) return null;
        if (value.Contains("..", StringComparison.Ordinal) || value.Contains('\\')) return null;

        if (value.StartsWith("/", StringComparison.Ordinal) && !value.StartsWith("//", StringComparison.Ordinal))
            return value;

        if (value.StartsWith("https://", StringComparison.OrdinalIgnoreCase))
            return value;

        if (value.StartsWith("data:image/", StringComparison.OrdinalIgnoreCase))
            return value;

        return null;
    }
}
