using FinTrack.Web.Data;
using FinTrack.Web.Models;
using FinTrack.Web.Services;
using FinTrack.Web.ViewModels;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace FinTrack.Web.Controllers;

[Authorize]
public sealed class HelpController(
    FinTrackDbContext db,
    UserManager<ApplicationUser> userManager,
    IConfiguration configuration,
    ILogger<HelpController> logger) : Controller
{
    [HttpGet]
    public async Task<IActionResult> Index(CancellationToken ct)
    {
        var user = await userManager.GetUserAsync(User);
        if (user is null) return Challenge();

        var unreadCount = await db.Notifications.CountAsync(x => x.UserId == user.Id && x.ReadAtUtc == null, ct);
        var waRaw = configuration["Support:WhatsAppNumber"] ?? "6281234567890";
        var waClean = new string(waRaw.Where(char.IsDigit).ToArray());
        if (string.IsNullOrWhiteSpace(waClean)) waClean = "6281234567890";

        var tgRaw = (configuration["Support:TelegramUsername"] ?? "fintrack_support").Trim().TrimStart('@');
        if (string.IsNullOrWhiteSpace(tgRaw)) tgRaw = "fintrack_support";

        var model = new HelpIndexViewModel
        {
            DisplayName = UserDisplayHelper.GetDisplayName(user),
            PreferredTheme = UserDisplayHelper.NormalizeTheme(user.PreferredTheme),
            AvatarUrl = UserDisplayHelper.GetSafeAvatarUrl(user.AvatarPath),
            UnreadNotificationCount = unreadCount,
            WhatsAppNumber = waClean,
            TelegramUsername = tgRaw
        };

        return View(model);
    }

    [HttpPost]
    [ValidateAntiForgeryToken]
    public async Task<IActionResult> SetTheme(string theme)
    {
        if (theme is not ("light" or "dark")) return BadRequest();

        var user = await userManager.GetUserAsync(User);
        if (user is null) return Challenge();

        user.PreferredTheme = theme;
        var result = await userManager.UpdateAsync(user);
        if (!result.Succeeded)
        {
            logger.LogWarning("Gagal memperbarui tema untuk pengguna {UserId}: {Errors}", user.Id,
                string.Join("; ", result.Errors.Select(e => e.Description)));
        }

        return RedirectToAction(nameof(Index));
    }
}
