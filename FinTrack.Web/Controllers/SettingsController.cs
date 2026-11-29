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
public sealed class SettingsController : Controller
{
    private const long MaxAvatarBytes = 2 * 1024 * 1024; // 2 MB
    private static readonly HashSet<string> AllowedAvatarExtensions = new(StringComparer.OrdinalIgnoreCase)
    {
        ".jpg", ".jpeg", ".png", ".webp"
    };

    private readonly FinTrackDbContext _db;
    private readonly UserManager<ApplicationUser> _userManager;
    private readonly SignInManager<ApplicationUser> _signInManager;
    private readonly IWebHostEnvironment _environment;
    private readonly ILogger<SettingsController> _logger;

    public SettingsController(
        FinTrackDbContext db,
        UserManager<ApplicationUser> userManager,
        SignInManager<ApplicationUser> signInManager,
        IWebHostEnvironment environment,
        ILogger<SettingsController> logger)
    {
        _db = db;
        _userManager = userManager;
        _signInManager = signInManager;
        _environment = environment;
        _logger = logger;
    }

    [HttpGet]
    public async Task<IActionResult> Index(CancellationToken ct)
    {
        var user = await _userManager.GetUserAsync(User);
        if (user is null) return Challenge();

        var model = await BuildViewModelAsync(user, ct);
        return View(model);
    }

    [HttpPost]
    [ValidateAntiForgeryToken]
    public async Task<IActionResult> UpdateProfile(
        [Bind(Prefix = "ProfileForm")] ProfileFormInput input,
        CancellationToken ct)
    {
        var user = await _userManager.GetUserAsync(User);
        if (user is null) return Challenge();

        input.DisplayName = input.DisplayName?.Trim() ?? string.Empty;
        input.PhoneNumber = string.IsNullOrWhiteSpace(input.PhoneNumber) ? null : input.PhoneNumber.Trim();

        if (input.AvatarFile is not null && input.AvatarFile.Length > 0)
        {
            var extension = Path.GetExtension(input.AvatarFile.FileName);
            if (!AllowedAvatarExtensions.Contains(extension))
            {
                ModelState.AddModelError("ProfileForm.AvatarFile", "Format foto harus JPG, PNG, atau WebP.");
            }
            else if (input.AvatarFile.Length > MaxAvatarBytes)
            {
                ModelState.AddModelError("ProfileForm.AvatarFile", "Ukuran foto profil maksimal 2 MB.");
            }
            else if (!await HasValidImageSignatureAsync(input.AvatarFile, extension, ct))
            {
                ModelState.AddModelError("ProfileForm.AvatarFile", "Isi file tidak sesuai dengan format gambar JPG, PNG, atau WebP yang valid.");
            }
        }

        if (!ModelState.IsValid)
        {
            var invalidModel = await BuildViewModelAsync(user, ct);
            invalidModel.ProfileForm = input;
            return View(nameof(Index), invalidModel);
        }

        user.DisplayName = input.DisplayName;
        user.PhoneNumber = input.PhoneNumber;

        string? webRoot = null;
        string? previousAvatarPath = null;
        string? newAvatarFullPath = null;

        if (input.AvatarFile is not null && input.AvatarFile.Length > 0)
        {
            var extension = Path.GetExtension(input.AvatarFile.FileName).ToLowerInvariant();
            var relativeFolder = Path.Combine("uploads", "avatars");
            webRoot = _environment.WebRootPath ?? Path.Combine(_environment.ContentRootPath, "wwwroot");
            var targetDir = Path.Combine(webRoot, relativeFolder);
            Directory.CreateDirectory(targetDir);

            var fileName = $"{user.Id}_{Guid.NewGuid():N}{extension}";
            newAvatarFullPath = Path.Combine(targetDir, fileName);

            await using (var stream = new FileStream(newAvatarFullPath, FileMode.CreateNew, FileAccess.Write, FileShare.None))
            {
                await input.AvatarFile.CopyToAsync(stream, ct);
            }

            previousAvatarPath = user.AvatarPath;
            user.AvatarPath = $"/uploads/avatars/{fileName}";
        }

        var result = await _userManager.UpdateAsync(user);
        if (!result.Succeeded)
        {
            if (newAvatarFullPath is not null && System.IO.File.Exists(newAvatarFullPath))
            {
                System.IO.File.Delete(newAvatarFullPath);
            }

            _logger.LogWarning("Gagal memperbarui profil untuk pengguna {UserId}: {Errors}",
                user.Id, string.Join("; ", result.Errors.Select(e => e.Description)));
            TempData["SettingsError"] = "Profil belum berhasil disimpan. Periksa kembali data yang dimasukkan.";
            return RedirectToAction(nameof(Index));
        }

        if (previousAvatarPath is not null && webRoot is not null)
        {
            DeleteLocalAvatarIfOwned(previousAvatarPath, webRoot);
        }

        await _signInManager.RefreshSignInAsync(user);
        TempData["SettingsSuccess"] = "Profil pribadi berhasil diperbarui.";
        return RedirectToAction(nameof(Index));
    }

    [HttpPost]
    [ValidateAntiForgeryToken]
    public async Task<IActionResult> RemoveAvatar()
    {
        var user = await _userManager.GetUserAsync(User);
        if (user is null) return Challenge();

        var previousAvatarPath = user.AvatarPath;
        user.AvatarPath = null;
        var result = await _userManager.UpdateAsync(user);
        if (!result.Succeeded)
        {
            _logger.LogWarning("Gagal menghapus foto profil untuk pengguna {UserId}: {Errors}",
                user.Id, string.Join("; ", result.Errors.Select(e => e.Description)));
            TempData["SettingsError"] = "Foto profil belum berhasil dihapus.";
            return RedirectToAction(nameof(Index));
        }

        var webRoot = _environment.WebRootPath ?? Path.Combine(_environment.ContentRootPath, "wwwroot");
        DeleteLocalAvatarIfOwned(previousAvatarPath, webRoot);

        TempData["SettingsSuccess"] = "Foto profil berhasil dihapus.";
        return RedirectToAction(nameof(Index));
    }

    [HttpPost]
    [ValidateAntiForgeryToken]
    public async Task<IActionResult> UpdatePreferences([Bind(Prefix = "PreferencesForm")] PreferencesFormInput input)
    {
        var user = await _userManager.GetUserAsync(User);
        if (user is null) return Challenge();

        user.PreferredTheme = UserDisplayHelper.NormalizeTheme(input.PreferredTheme);
        user.CurrencyFormat = UserDisplayHelper.NormalizeCurrencyFormat(input.CurrencyFormat);
        user.ReduceMotion = input.ReduceMotion;

        var result = await _userManager.UpdateAsync(user);
        if (!result.Succeeded)
        {
            TempData["SettingsError"] = "Preferensi tampilan belum berhasil disimpan.";
            return RedirectToAction(nameof(Index));
        }

        TempData["SettingsSuccess"] = "Preferensi tampilan berhasil diperbarui.";
        return RedirectToAction(nameof(Index));
    }

    [HttpPost]
    [ValidateAntiForgeryToken]
    public async Task<IActionResult> UpdateNotifications([Bind(Prefix = "NotificationsForm")] NotificationsFormInput input)
    {
        var user = await _userManager.GetUserAsync(User);
        if (user is null) return Challenge();

        user.NotifyBills = input.NotifyBills;
        user.NotifyBudgets = input.NotifyBudgets;
        user.MonthlySummary = input.MonthlySummary;

        var result = await _userManager.UpdateAsync(user);
        if (!result.Succeeded)
        {
            TempData["SettingsError"] = "Preferensi notifikasi belum berhasil disimpan.";
            return RedirectToAction(nameof(Index));
        }

        TempData["SettingsSuccess"] = "Preferensi notifikasi berhasil disimpan.";
        return RedirectToAction(nameof(Index));
    }

    [HttpPost]
    [ValidateAntiForgeryToken]
    public async Task<IActionResult> ChangePassword(
        [Bind(Prefix = "PasswordForm")] ChangePasswordFormInput input,
        CancellationToken ct)
    {
        var user = await _userManager.GetUserAsync(User);
        if (user is null) return Challenge();

        if (!ModelState.IsValid)
        {
            var invalidModel = await BuildViewModelAsync(user, ct);
            return View(nameof(Index), invalidModel);
        }

        var result = await _userManager.ChangePasswordAsync(user, input.CurrentPassword, input.NewPassword);
        if (!result.Succeeded)
        {
            foreach (var error in result.Errors)
            {
                var message = error.Code switch
                {
                    "PasswordMismatch" => "Kata sandi saat ini tidak sesuai.",
                    "PasswordTooShort" => "Kata sandi baru minimal 8 karakter.",
                    "PasswordRequiresDigit" => "Kata sandi baru harus mengandung angka.",
                    "PasswordRequiresUpper" => "Kata sandi baru harus mengandung huruf besar.",
                    "PasswordRequiresLower" => "Kata sandi baru harus mengandung huruf kecil.",
                    _ => error.Description
                };
                ModelState.AddModelError("PasswordForm.CurrentPassword", message);
            }

            var invalidModel = await BuildViewModelAsync(user, ct);
            return View(nameof(Index), invalidModel);
        }

        await _signInManager.RefreshSignInAsync(user);
        _logger.LogInformation("Kata sandi berhasil diperbarui untuk pengguna {UserId}.", user.Id);
        TempData["SettingsSuccess"] = "Kata sandi akun berhasil diperbarui.";
        return RedirectToAction(nameof(Index));
    }

    [HttpPost]
    [ValidateAntiForgeryToken]
    public async Task<IActionResult> SetTheme(string theme)
    {
        if (theme is not ("light" or "dark")) return BadRequest();

        var user = await _userManager.GetUserAsync(User);
        if (user is null) return Challenge();

        user.PreferredTheme = theme;
        var result = await _userManager.UpdateAsync(user);
        if (!result.Succeeded)
        {
            _logger.LogWarning("Gagal memperbarui tema untuk pengguna {UserId}: {Errors}",
                user.Id, string.Join("; ", result.Errors.Select(e => e.Description)));
            TempData["SettingsError"] = "Preferensi tema belum berhasil disimpan.";
        }

        return RedirectToAction(nameof(Index));
    }

    private async Task<SettingsIndexViewModel> BuildViewModelAsync(ApplicationUser user, CancellationToken ct)
    {
        var unreadCount = await _db.Notifications.AsNoTracking()
            .CountAsync(x => x.ReadAtUtc == null, ct);

        var categories = await _db.Categories.AsNoTracking()
            .Where(x => x.UserId == user.Id)
            .OrderBy(x => x.Type)
            .ThenByDescending(x => x.IsDefault)
            .ThenBy(x => x.Name)
            .Select(x => new SettingsCategoryItemViewModel
            {
                Id = x.Id,
                Name = x.Name,
                Type = x.Type.ToString(),
                Icon = string.IsNullOrWhiteSpace(x.Icon) ? "bi-tag" : x.Icon,
                IsDefault = x.IsDefault
            })
            .ToListAsync(ct);

        return new SettingsIndexViewModel
        {
            DisplayName = UserDisplayHelper.GetDisplayName(user),
            Email = user.Email ?? string.Empty,
            PhoneNumber = user.PhoneNumber,
            AvatarUrl = UserDisplayHelper.GetSafeAvatarUrl(user.AvatarPath),
            PreferredTheme = UserDisplayHelper.NormalizeTheme(user.PreferredTheme),
            CurrencyFormat = UserDisplayHelper.NormalizeCurrencyFormat(user.CurrencyFormat),
            ReduceMotion = user.ReduceMotion,
            NotifyBills = user.NotifyBills,
            NotifyBudgets = user.NotifyBudgets,
            MonthlySummary = user.MonthlySummary,
            EmailConfirmed = user.EmailConfirmed,
            UnreadNotificationCount = unreadCount,
            ProfileForm = new ProfileFormInput
            {
                DisplayName = user.DisplayName,
                PhoneNumber = user.PhoneNumber
            },
            PreferencesForm = new PreferencesFormInput
            {
                PreferredTheme = UserDisplayHelper.NormalizeTheme(user.PreferredTheme),
                CurrencyFormat = UserDisplayHelper.NormalizeCurrencyFormat(user.CurrencyFormat),
                ReduceMotion = user.ReduceMotion
            },
            NotificationsForm = new NotificationsFormInput
            {
                NotifyBills = user.NotifyBills,
                NotifyBudgets = user.NotifyBudgets,
                MonthlySummary = user.MonthlySummary
            },
            Categories = categories
        };
    }

    private static void DeleteLocalAvatarIfOwned(string? avatarPath, string webRoot)
    {
        if (string.IsNullOrWhiteSpace(avatarPath) || !avatarPath.StartsWith("/uploads/avatars/", StringComparison.Ordinal))
            return;

        var fileName = Path.GetFileName(avatarPath);
        if (string.IsNullOrWhiteSpace(fileName)) return;

        var fullPath = Path.Combine(webRoot, "uploads", "avatars", fileName);
        if (System.IO.File.Exists(fullPath))
        {
            System.IO.File.Delete(fullPath);
        }
    }

    private static async Task<bool> HasValidImageSignatureAsync(IFormFile file, string extension, CancellationToken ct)
    {
        var buffer = new byte[12];
        await using var stream = file.OpenReadStream();
        var bytesRead = await stream.ReadAsync(buffer.AsMemory(0, buffer.Length), ct);

        return extension.ToLowerInvariant() switch
        {
            ".jpg" or ".jpeg" => bytesRead >= 3 && buffer[0] == 0xFF && buffer[1] == 0xD8 && buffer[2] == 0xFF,
            ".png" => bytesRead >= 8 && buffer[0] == 0x89 && buffer[1] == 0x50 && buffer[2] == 0x4E && buffer[3] == 0x47
                && buffer[4] == 0x0D && buffer[5] == 0x0A && buffer[6] == 0x1A && buffer[7] == 0x0A,
            ".webp" => bytesRead >= 12 && buffer[0] == 0x52 && buffer[1] == 0x49 && buffer[2] == 0x46 && buffer[3] == 0x46
                && buffer[8] == 0x57 && buffer[9] == 0x45 && buffer[10] == 0x42 && buffer[11] == 0x50,
            _ => false
        };
    }
}
