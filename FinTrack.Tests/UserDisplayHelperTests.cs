using FinTrack.Web.Models;
using FinTrack.Web.Services;
using Xunit;

namespace FinTrack.Tests;

public sealed class UserDisplayHelperTests
{
    [Theory]
    [InlineData("dark", "dark")]
    [InlineData("DARK", "dark")]
    [InlineData("light", "light")]
    [InlineData("invalid", "light")]
    [InlineData(null, "light")]
    public void NormalizeTheme_ReturnsExpectedValue(string? input, string expected)
    {
        Assert.Equal(expected, UserDisplayHelper.NormalizeTheme(input));
    }

    [Theory]
    [InlineData("compact", "compact")]
    [InlineData("suffix", "suffix")]
    [InlineData("space", "space")]
    [InlineData("unknown", "space")]
    [InlineData(null, "space")]
    public void NormalizeCurrencyFormat_ReturnsExpectedValue(string? input, string expected)
    {
        Assert.Equal(expected, UserDisplayHelper.NormalizeCurrencyFormat(input));
    }

    [Theory]
    [InlineData("/uploads/avatars/user1.png", "/uploads/avatars/user1.png")]
    [InlineData("https://example.com/avatar.jpg", "https://example.com/avatar.jpg")]
    [InlineData("data:image/png;base64,abc", "data:image/png;base64,abc")]
    [InlineData("//evil.com/x.png", null)]
    [InlineData("/uploads/../secret.txt", null)]
    [InlineData("C:\\secret\\avatar.png", null)]
    [InlineData("javascript:alert(1)", null)]
    [InlineData("", null)]
    [InlineData(null, null)]
    public void GetSafeAvatarUrl_RejectsUnsafeUrls(string? input, string? expected)
    {
        Assert.Equal(expected, UserDisplayHelper.GetSafeAvatarUrl(input));
    }

    [Fact]
    public void GetDisplayName_FallsBackToEmailOrDefault()
    {
        Assert.Equal("Budi", UserDisplayHelper.GetDisplayName(new ApplicationUser { DisplayName = "Budi", Email = "budi@example.com" }));
        Assert.Equal("budi@example.com", UserDisplayHelper.GetDisplayName(new ApplicationUser { DisplayName = " ", Email = "budi@example.com" }));
        Assert.Equal("Pengguna FinTrack", UserDisplayHelper.GetDisplayName(new ApplicationUser()));
    }
}
