using System.ComponentModel.DataAnnotations;
using FinTrack.Web.Models;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.RazorPages;

namespace FinTrack.Web.Areas.Identity.Pages.Account;

public sealed class LoginModel(SignInManager<ApplicationUser> signInManager, ILogger<LoginModel> logger) : PageModel
{
    [BindProperty]
    public InputModel Input { get; set; } = new();

    [BindProperty(SupportsGet = true)]
    public string? ReturnUrl { get; set; }

    [TempData]
    public string? ErrorMessage { get; set; }

    public sealed class InputModel
    {
        [Required(ErrorMessage = "Alamat email wajib diisi.")]
        [EmailAddress(ErrorMessage = "Format alamat email belum benar.")]
        [Display(Name = "Alamat email")]
        public string Email { get; set; } = string.Empty;

        [Required(ErrorMessage = "Kata sandi wajib diisi.")]
        [DataType(DataType.Password)]
        [Display(Name = "Kata sandi")]
        public string Password { get; set; } = string.Empty;

        [Display(Name = "Ingat saya")]
        public bool RememberMe { get; set; }
    }

    public void OnGet()
    {
        if (!string.IsNullOrEmpty(ErrorMessage))
            ModelState.AddModelError(string.Empty, ErrorMessage);
    }

    public async Task<IActionResult> OnPostAsync()
    {
        if (!ModelState.IsValid)
            return Page();

        var result = await signInManager.PasswordSignInAsync(
            Input.Email.Trim(),
            Input.Password,
            Input.RememberMe,
            lockoutOnFailure: true);

        if (result.Succeeded)
        {
            var cookieTheme = Request.Cookies["fintrack-theme"];
            if (cookieTheme is "dark" or "light")
            {
                var user = await signInManager.UserManager.FindByEmailAsync(Input.Email.Trim());
                if (user is not null && !string.Equals(user.PreferredTheme, cookieTheme, StringComparison.OrdinalIgnoreCase))
                {
                    user.PreferredTheme = cookieTheme;
                    await signInManager.UserManager.UpdateAsync(user);
                }
            }

            logger.LogInformation("Pengguna berhasil masuk ke FinTrack.");
            if (!string.IsNullOrWhiteSpace(ReturnUrl) && Url.IsLocalUrl(ReturnUrl))
                return LocalRedirect(ReturnUrl);

            return LocalRedirect("/Dashboard");
        }

        if (result.IsLockedOut)
        {
            ModelState.AddModelError(string.Empty, "Akun dikunci sementara karena terlalu banyak percobaan masuk. Coba lagi sekitar 10 menit.");
            return Page();
        }

        if (result.RequiresTwoFactor)
        {
            ModelState.AddModelError(string.Empty, "Akun memerlukan verifikasi tambahan yang belum diaktifkan pada versi ini.");
            return Page();
        }

        ModelState.AddModelError(string.Empty, "Email atau kata sandi tidak sesuai.");
        return Page();
    }
}
