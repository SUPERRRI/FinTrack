using System.ComponentModel.DataAnnotations;
using FinTrack.Web.Models;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.RazorPages;

namespace FinTrack.Web.Areas.Identity.Pages.Account;

public sealed class RegisterModel(
    UserManager<ApplicationUser> userManager,
    SignInManager<ApplicationUser> signInManager,
    ILogger<RegisterModel> logger) : PageModel
{
    [BindProperty]
    public InputModel Input { get; set; } = new();

    [BindProperty(SupportsGet = true)]
    public string? ReturnUrl { get; set; }

    public sealed class InputModel
    {
        [Required(ErrorMessage = "Nama lengkap wajib diisi.")]
        [StringLength(100, MinimumLength = 2, ErrorMessage = "Nama harus terdiri dari 2 sampai 100 karakter.")]
        [Display(Name = "Nama lengkap")]
        public string FullName { get; set; } = string.Empty;

        [Required(ErrorMessage = "Alamat email wajib diisi.")]
        [EmailAddress(ErrorMessage = "Format alamat email belum benar.")]
        [StringLength(256, ErrorMessage = "Alamat email terlalu panjang.")]
        [Display(Name = "Alamat email")]
        public string Email { get; set; } = string.Empty;

        [Required(ErrorMessage = "Kata sandi wajib diisi.")]
        [StringLength(100, MinimumLength = 8, ErrorMessage = "Kata sandi minimal 8 karakter.")]
        [DataType(DataType.Password)]
        [Display(Name = "Kata sandi")]
        public string Password { get; set; } = string.Empty;

        [Required(ErrorMessage = "Konfirmasi kata sandi wajib diisi.")]
        [DataType(DataType.Password)]
        [Compare(nameof(Password), ErrorMessage = "Konfirmasi kata sandi tidak sama.")]
        [Display(Name = "Konfirmasi kata sandi")]
        public string ConfirmPassword { get; set; } = string.Empty;
    }

    public void OnGet()
    {
    }

    public async Task<IActionResult> OnPostAsync()
    {
        if (!ModelState.IsValid)
            return Page();

        var cookieTheme = Request.Cookies["fintrack-theme"] is "dark" ? "dark" : "light";
        var normalizedEmail = Input.Email.Trim();
        var user = new ApplicationUser
        {
            UserName = normalizedEmail,
            Email = normalizedEmail,
            DisplayName = Input.FullName.Trim(),
            CreatedAtUtc = DateTime.UtcNow,
            PreferredTheme = cookieTheme,
            CurrencyFormat = "space",
            NotifyBills = true,
            NotifyBudgets = true,
            MonthlySummary = false,
            ReduceMotion = false
        };

        var result = await userManager.CreateAsync(user, Input.Password);
        if (!result.Succeeded)
        {
            foreach (var error in result.Errors)
                ModelState.AddModelError(string.Empty, TranslateIdentityError(error.Code));

            return Page();
        }

        logger.LogInformation("Akun FinTrack baru berhasil dibuat untuk {UserId}.", user.Id);
        await signInManager.SignInAsync(user, isPersistent: false);

        if (!string.IsNullOrWhiteSpace(ReturnUrl) && Url.IsLocalUrl(ReturnUrl))
            return LocalRedirect(ReturnUrl);

        return LocalRedirect("/Dashboard");
    }

    private static string TranslateIdentityError(string code) => code switch
    {
        "DuplicateEmail" => "Email tersebut sudah terdaftar. Gunakan email lain atau masuk ke akunmu.",
        "DuplicateUserName" => "Email tersebut sudah digunakan sebagai nama pengguna.",
        "PasswordTooShort" => "Kata sandi minimal 8 karakter.",
        "PasswordRequiresDigit" => "Kata sandi harus mengandung setidaknya satu angka.",
        "PasswordRequiresUpper" => "Kata sandi harus mengandung setidaknya satu huruf besar.",
        "PasswordRequiresLower" => "Kata sandi harus mengandung setidaknya satu huruf kecil.",
        _ => "Akun belum dapat dibuat. Periksa kembali data yang dimasukkan."
    };
}
