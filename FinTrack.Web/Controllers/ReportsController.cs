using System.Globalization;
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
public sealed class ReportsController(
    FinTrackDbContext db,
    UserManager<ApplicationUser> userManager,
    FinancialReportService reportService,
    PdfReportExporter pdfExporter,
    ExcelReportExporter excelExporter,
    ILogger<ReportsController> logger) : Controller
{
    [HttpGet]
    public async Task<IActionResult> Index(DateOnly? from, DateOnly? to, int? walletId, string? preset, CancellationToken ct)
    {
        var userId = userManager.GetUserId(User);
        if (string.IsNullOrWhiteSpace(userId)) return Challenge();

        var today = DateOnly.FromDateTime(DateTime.Today);
        preset = string.IsNullOrWhiteSpace(preset) ? "month" : preset.ToLowerInvariant();
        var (start, end) = ResolvePeriod(preset, today, from, to);
        (start, end, var notice) = ClampAndValidatePeriod(start, end, today);
        if (!string.IsNullOrEmpty(notice))
            TempData["ReportNotice"] = notice;

        var model = await reportService.BuildAsync(userId, start, end, walletId, ct, FinancialReportService.MaxWebTransactionRows);
        model.Preset = preset;
        var user = await userManager.FindByIdAsync(userId);
        model.DisplayName = user is null ? "Pengguna FinTrack" : UserDisplayHelper.GetDisplayName(user);
        model.AvatarUrl = UserDisplayHelper.GetSafeAvatarUrl(user?.AvatarPath);
        model.PreferredTheme = UserDisplayHelper.NormalizeTheme(user?.PreferredTheme);
        model.CurrencyFormat = UserDisplayHelper.NormalizeCurrencyFormat(user?.CurrencyFormat);
        model.UnreadNotificationCount = await db.Notifications.CountAsync(x => x.UserId == userId && x.ReadAtUtc == null, ct);
        ViewData["Title"] = "Laporan Keuangan";
        ViewData["ActiveMenu"] = "Reports";
        ViewData["DisplayName"] = model.DisplayName;
        ViewData["AvatarUrl"] = model.AvatarUrl;
        ViewData["PreferredTheme"] = model.PreferredTheme;
        ViewData["ThemeController"] = "Reports";
        ViewData["ThemeFrom"] = from;
        ViewData["ThemeTo"] = to;
        ViewData["ThemeWalletId"] = walletId;
        ViewData["ThemePreset"] = preset;
        ViewData["UnreadNotificationCount"] = model.UnreadNotificationCount;
        return View(model);
    }


    [HttpPost]
    [ValidateAntiForgeryToken]
    public async Task<IActionResult> SetTheme(string theme, DateOnly? from, DateOnly? to, int? walletId, string? preset, CancellationToken ct)
    {
        if (theme is not ("light" or "dark")) return BadRequest();

        var user = await userManager.GetUserAsync(User);
        if (user is null) return Challenge();

        user.PreferredTheme = theme;
        var result = await userManager.UpdateAsync(user);
        if (!result.Succeeded)
        {
            logger.LogWarning("Gagal memperbarui tema untuk pengguna {UserId}: {Errors}", user.Id,
                string.Join("; ", result.Errors.Select(error => error.Description)));
        }

        return RedirectToAction(nameof(Index), new { from, to, walletId, preset });
    }

    [HttpGet]
    public async Task<IActionResult> ExportPdf(DateOnly? from, DateOnly? to, int? walletId, string? preset, CancellationToken ct)
    {
        var model = await BuildExportModel(from, to, walletId, preset, ct);
        if (model is null) return Challenge();
        var bytes = pdfExporter.Export(model);
        return File(bytes, "application/pdf", $"FinTrack-Laporan-{model.DateFrom:yyyyMMdd}-{model.DateTo:yyyyMMdd}.pdf");
    }

    [HttpGet]
    public async Task<IActionResult> ExportExcel(DateOnly? from, DateOnly? to, int? walletId, string? preset, CancellationToken ct)
    {
        var model = await BuildExportModel(from, to, walletId, preset, ct);
        if (model is null) return Challenge();
        var bytes = excelExporter.Export(model);
        return File(bytes, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            $"FinTrack-Laporan-{model.DateFrom:yyyyMMdd}-{model.DateTo:yyyyMMdd}.xlsx");
    }

    private async Task<FinancialReportViewModel?> BuildExportModel(DateOnly? from, DateOnly? to, int? walletId, string? preset, CancellationToken ct)
    {
        var userId = userManager.GetUserId(User);
        if (string.IsNullOrWhiteSpace(userId)) return null;
        var today = DateOnly.FromDateTime(DateTime.Today);
        var period = ResolvePeriod(preset ?? "month", today, from, to);
        var (start, end, _) = ClampAndValidatePeriod(period.Start, period.End, today);
        return await reportService.BuildAsync(userId, start, end, walletId, ct, FinancialReportService.MaxExportTransactionRows);
    }

    private static (DateOnly Start, DateOnly End, string? Notice) ClampAndValidatePeriod(DateOnly start, DateOnly end, DateOnly today)
    {
        var minDate = new DateOnly(2000, 1, 1);
        string? notice = null;
        if (start > end) (start, end) = (end, start);

        if (end > today)
        {
            end = today;
            notice = "Tanggal akhir laporan disesuaikan ke hari ini (tidak boleh di masa depan).";
        }

        if (start < minDate)
        {
            start = minDate;
            notice ??= "Tanggal awal laporan disesuaikan ke batas minimum tahun 2000.";
        }

        if (start > end) start = end;

        if (end.DayNumber - start.DayNumber > FinancialReportService.MaxReportDays)
        {
            start = end.AddDays(-FinancialReportService.MaxReportDays);
            notice = "Rentang periode laporan dibatasi maksimal 5 tahun agar performa tetap optimal.";
        }

        return (start, end, notice);
    }

    private static (DateOnly Start, DateOnly End) ResolvePeriod(string preset, DateOnly today, DateOnly? from, DateOnly? to)
    {
        var firstMonth = new DateOnly(today.Year, today.Month, 1);
        return preset switch
        {
            "today" => (today, today),
            "7days" => (today.AddDays(-6), today),
            "previous" => (firstMonth.AddMonths(-1), firstMonth.AddDays(-1)),
            "year" => (new DateOnly(today.Year, 1, 1), today),
            "custom" when from.HasValue && to.HasValue => (from.Value, to.Value),
            _ => (firstMonth, today)
        };
    }
}
