using System.ComponentModel.DataAnnotations;
using Microsoft.AspNetCore.Http;

namespace FinTrack.Web.ViewModels;

public sealed class SettingsIndexViewModel
{
    public string DisplayName { get; set; } = string.Empty;
    public string Email { get; set; } = string.Empty;
    public string? PhoneNumber { get; set; }
    public string? AvatarUrl { get; set; }
    public string PreferredTheme { get; set; } = "light";
    public string CurrencyFormat { get; set; } = "space";
    public bool ReduceMotion { get; set; }
    public bool NotifyBills { get; set; } = true;
    public bool NotifyBudgets { get; set; } = true;
    public bool MonthlySummary { get; set; }
    public bool EmailConfirmed { get; set; }
    public int UnreadNotificationCount { get; set; }

    public ProfileFormInput ProfileForm { get; set; } = new();
    public PreferencesFormInput PreferencesForm { get; set; } = new();
    public NotificationsFormInput NotificationsForm { get; set; } = new();
    public ChangePasswordFormInput PasswordForm { get; set; } = new();
    public List<SettingsCategoryItemViewModel> Categories { get; set; } = [];
}

public sealed class SettingsCategoryItemViewModel
{
    public int Id { get; init; }
    public string Name { get; init; } = string.Empty;
    public string Type { get; init; } = "Expense";
    public string Icon { get; init; } = "bi-tag";
    public bool IsDefault { get; init; }
}

public sealed class ProfileFormInput
{
    [Required(ErrorMessage = "Nama lengkap wajib diisi.")]
    [StringLength(100, MinimumLength = 2, ErrorMessage = "Nama harus terdiri dari 2 sampai 100 karakter.")]
    public string DisplayName { get; set; } = string.Empty;

    [Phone(ErrorMessage = "Format nomor telepon tidak valid.")]
    [StringLength(20, ErrorMessage = "Nomor telepon maksimal 20 karakter.")]
    public string? PhoneNumber { get; set; }

    public IFormFile? AvatarFile { get; set; }
}

public sealed class PreferencesFormInput
{
    [Required]
    public string PreferredTheme { get; set; } = "light";

    [Required]
    public string CurrencyFormat { get; set; } = "space";

    public bool ReduceMotion { get; set; }
}

public sealed class NotificationsFormInput
{
    public bool NotifyBills { get; set; }
    public bool NotifyBudgets { get; set; }
    public bool MonthlySummary { get; set; }
}

public sealed class ChangePasswordFormInput
{
    [Required(ErrorMessage = "Kata sandi saat ini wajib diisi.")]
    [DataType(DataType.Password)]
    public string CurrentPassword { get; set; } = string.Empty;

    [Required(ErrorMessage = "Kata sandi baru wajib diisi.")]
    [StringLength(100, MinimumLength = 8, ErrorMessage = "Kata sandi baru minimal 8 karakter.")]
    [DataType(DataType.Password)]
    public string NewPassword { get; set; } = string.Empty;

    [Required(ErrorMessage = "Konfirmasi kata sandi wajib diisi.")]
    [DataType(DataType.Password)]
    [Compare(nameof(NewPassword), ErrorMessage = "Konfirmasi kata sandi baru tidak sama.")]
    public string ConfirmPassword { get; set; } = string.Empty;
}
