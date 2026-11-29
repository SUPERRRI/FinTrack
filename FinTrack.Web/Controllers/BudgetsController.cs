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
public sealed class BudgetsController : Controller
{
    private readonly FinTrackDbContext _db;
    private readonly UserManager<ApplicationUser> _userManager;
    private readonly ILogger<BudgetsController> _logger;

    public BudgetsController(
        FinTrackDbContext db,
        UserManager<ApplicationUser> userManager,
        ILogger<BudgetsController> logger)
    {
        _db = db;
        _userManager = userManager;
        _logger = logger;
    }

    [HttpGet]
    public async Task<IActionResult> Index(int? month, int? year, bool openAdd = false, CancellationToken cancellationToken = default)
    {
        var model = await BuildIndexViewModelAsync(month, year, cancellationToken);
        if (openAdd)
        {
            model.BudgetForm = new BudgetFormInput
            {
                Month = model.SelectedMonth,
                Year = model.SelectedYear
            };
            model.OpenModal = "budgetModal";
        }

        return View(model);
    }

    [HttpPost]
    [ValidateAntiForgeryToken]
    public async Task<IActionResult> Save(
        [Bind(Prefix = "BudgetForm")] BudgetFormInput input,
        CancellationToken cancellationToken)
    {
        var userId = _userManager.GetUserId(User);
        if (string.IsNullOrWhiteSpace(userId)) return Challenge();

        input.Note = NormalizeOptional(input.Note);

        if (input.Month is < 1 or > 12)
            ModelState.AddModelError("BudgetForm.Month", "Pilih bulan yang valid.");
        if (input.Year is < 2000 or > 2100)
            ModelState.AddModelError("BudgetForm.Year", "Tahun anggaran harus antara 2000–2100.");

        var category = await _db.Categories.SingleOrDefaultAsync(
            item => item.Id == input.CategoryId,
            cancellationToken);
        if (category is null)
            ModelState.AddModelError("BudgetForm.CategoryId", "Kategori tidak ditemukan.");
        else if (category.Type != CategoryType.Expense)
            ModelState.AddModelError("BudgetForm.CategoryId", "Anggaran hanya dapat dibuat untuk kategori pengeluaran.");

        if (ModelState.IsValid)
        {
            var duplicate = await _db.Budgets.AnyAsync(item =>
                item.Id != (input.Id ?? 0) &&
                item.CategoryId == input.CategoryId &&
                item.Year == input.Year &&
                item.Month == input.Month,
                cancellationToken);

            if (duplicate)
                ModelState.AddModelError("BudgetForm.CategoryId", "Kategori tersebut sudah memiliki anggaran pada bulan dan tahun yang dipilih.");
        }

        if (!ModelState.IsValid)
            return await ReturnIndexWithBudgetModalAsync(input, cancellationToken);

        var isNew = !input.Id.HasValue;
        Budget budget;
        if (isNew)
        {
            budget = new Budget
            {
                UserId = userId,
                CreatedAtUtc = DateTime.UtcNow
            };
            _db.Budgets.Add(budget);
        }
        else
        {
            var existingId = input.Id.GetValueOrDefault();
            var existing = await _db.Budgets.SingleOrDefaultAsync(
                item => item.Id == existingId,
                cancellationToken);
            if (existing is null) return NotFound();
            budget = existing;
        }

        budget.CategoryId = category!.Id;
        budget.Year = input.Year;
        budget.Month = input.Month;
        budget.LimitAmount = input.LimitAmount;
        budget.Note = input.Note;

        try
        {
            await _db.SaveChangesAsync(cancellationToken);
            TempData["BudgetSuccess"] = isNew
                ? $"Anggaran kategori {category.Name} berhasil ditambahkan. Pengeluaran akan dihitung otomatis dari transaksi."
                : $"Anggaran kategori {category.Name} berhasil diperbarui.";
        }
        catch (DbUpdateException exception)
        {
            _logger.LogWarning(exception, "Gagal menyimpan anggaran untuk pengguna {UserId}.", userId);
            ModelState.AddModelError(string.Empty, "Anggaran belum berhasil disimpan. Periksa kategori, periode, dan nominal, lalu coba kembali.");
            return await ReturnIndexWithBudgetModalAsync(input, cancellationToken);
        }

        return RedirectToAction(nameof(Index), new { month = input.Month, year = input.Year });
    }

    [HttpPost]
    [ValidateAntiForgeryToken]
    public async Task<IActionResult> Delete(int id, int month, int year, CancellationToken cancellationToken)
    {
        var budget = await _db.Budgets
            .Include(item => item.Category)
            .SingleOrDefaultAsync(item => item.Id == id, cancellationToken);
        if (budget is null) return NotFound();

        var categoryName = budget.Category.Name;
        _db.Budgets.Remove(budget);
        await _db.SaveChangesAsync(cancellationToken);
        TempData["BudgetSuccess"] = $"Anggaran {categoryName} berhasil dihapus. Riwayat transaksi tidak diubah.";

        return RedirectToAction(nameof(Index), new { month, year });
    }

    [HttpPost]
    [ValidateAntiForgeryToken]
    public async Task<IActionResult> SetTheme(string theme, int month, int year, CancellationToken cancellationToken)
    {
        if (theme is not ("light" or "dark")) return BadRequest();
        var user = await _userManager.GetUserAsync(User);
        if (user is null) return Challenge();

        user.PreferredTheme = theme;
        var result = await _userManager.UpdateAsync(user);
        if (!result.Succeeded)
        {
            _logger.LogWarning("Gagal memperbarui tema untuk pengguna {UserId}: {Errors}",
                user.Id, string.Join("; ", result.Errors.Select(error => error.Description)));
            TempData["BudgetError"] = "Preferensi tema belum berhasil disimpan.";
        }

        return RedirectToAction(nameof(Index), new { month, year });
    }

    private async Task<IActionResult> ReturnIndexWithBudgetModalAsync(
        BudgetFormInput input,
        CancellationToken cancellationToken)
    {
        var model = await BuildIndexViewModelAsync(input.Month, input.Year, cancellationToken);
        model.BudgetForm = input;
        model.OpenModal = "budgetModal";
        return View("Index", model);
    }

    private async Task<BudgetsIndexViewModel> BuildIndexViewModelAsync(
        int? month,
        int? year,
        CancellationToken cancellationToken)
    {
        var user = await _userManager.GetUserAsync(User);
        if (user is null) throw new InvalidOperationException("Pengguna yang sedang login tidak ditemukan.");

        var today = DateOnly.FromDateTime(DateTime.Today);
        var selectedMonth = month is >= 1 and <= 12 ? month.Value : today.Month;
        var selectedYear = year is >= 2000 and <= 2100 ? year.Value : today.Year;
        var model = new BudgetsIndexViewModel
        {
            DisplayName = UserDisplayHelper.GetDisplayName(user),
            AvatarUrl = UserDisplayHelper.GetSafeAvatarUrl(user.AvatarPath),
            PreferredTheme = UserDisplayHelper.NormalizeTheme(user.PreferredTheme),
            CurrencyFormat = UserDisplayHelper.NormalizeCurrencyFormat(user.CurrencyFormat),
            SelectedMonth = selectedMonth,
            SelectedYear = selectedYear,
            BudgetForm = new BudgetFormInput { Month = selectedMonth, Year = selectedYear },
            DatabaseConnected = await _db.Database.CanConnectAsync(cancellationToken)
        };

        if (!model.DatabaseConnected) return model;

        model.Categories = await _db.Categories.AsNoTracking()
            .Where(item => item.Type == CategoryType.Expense)
            .OrderBy(item => item.Name)
            .Select(item => new BudgetCategoryOptionViewModel
            {
                Id = item.Id,
                Name = item.Name,
                Icon = item.Icon,
                Color = item.Color
            })
            .ToListAsync(cancellationToken);

        var budgets = await _db.Budgets.AsNoTracking()
            .Include(item => item.Category)
            .Where(item => item.Year == selectedYear && item.Month == selectedMonth)
            .OrderBy(item => item.Category.Name)
            .ToListAsync(cancellationToken);

        var periodStart = new DateOnly(selectedYear, selectedMonth, 1);
        var periodEnd = periodStart.AddMonths(1);
        var spentByCategory = await _db.Transactions.AsNoTracking()
            .Where(item => item.Type == TransactionType.Expense &&
                           item.TransactionDate >= periodStart &&
                           item.TransactionDate < periodEnd)
            .GroupBy(item => item.CategoryId)
            .Select(group => new { CategoryId = group.Key, Amount = group.Sum(item => item.Amount) })
            .ToDictionaryAsync(item => item.CategoryId, item => item.Amount, cancellationToken);

        model.Budgets = budgets.Select(item => new BudgetRowViewModel
        {
            Id = item.Id,
            CategoryId = item.CategoryId,
            CategoryName = item.Category.Name,
            CategoryIcon = item.Category.Icon,
            CategoryColor = item.Category.Color,
            LimitAmount = item.LimitAmount,
            SpentAmount = spentByCategory.TryGetValue(item.CategoryId, out var spent) ? spent : 0m,
            Note = item.Note
        }).ToList();

        model.BudgetCount = model.Budgets.Count;
        model.TotalLimit = model.Budgets.Sum(item => item.LimitAmount);
        model.TotalSpent = model.Budgets.Sum(item => item.SpentAmount);
        model.OverBudgetCount = model.Budgets.Count(item => item.IsOverBudget);
        model.NearLimitCount = model.Budgets.Count(item => item.IsNearLimit);
        model.UnreadNotificationCount = await _db.Notifications.AsNoTracking()
            .CountAsync(item => item.ReadAtUtc == null, cancellationToken);

        return model;
    }

    private static string? NormalizeOptional(string? value)
        => string.IsNullOrWhiteSpace(value) ? null : value.Trim();
}
