
using System.Data;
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
public sealed class SavingsGoalsController : Controller
{
    private readonly FinTrackDbContext _db;
    private readonly UserManager<ApplicationUser> _userManager;
    private readonly IWalletBalanceService _walletBalances;
    private readonly ILogger<SavingsGoalsController> _logger;

    public SavingsGoalsController(
        FinTrackDbContext db,
        UserManager<ApplicationUser> userManager,
        IWalletBalanceService walletBalances,
        ILogger<SavingsGoalsController> logger)
    {
        _db = db;
        _userManager = userManager;
        _walletBalances = walletBalances;
        _logger = logger;
    }

    [HttpGet]
    public async Task<IActionResult> Index(CancellationToken ct)
    {
        var user = await _userManager.GetUserAsync(User);
        if (user is null) return Challenge();

        var allGoals = await _db.SavingsGoals
            .AsNoTracking()
            .Where(x => x.UserId == user.Id)
            .OrderByDescending(x => x.CreatedAtUtc)
            .ToListAsync(ct);

        var goals = allGoals.Where(x => !x.IsArchived).ToList();
        var archivedGoals = allGoals.Where(x => x.IsArchived).ToList();
        // Ambil kontribusi untuk target aktif maupun arsip agar riwayat tetap utuh.
        var ids = allGoals.Select(x => x.Id).ToList();

        var totals = await _db.GoalContributions
            .AsNoTracking()
            .Where(x => ids.Contains(x.SavingsGoalId))
            .GroupBy(x => x.SavingsGoalId)
            .Select(g => new
            {
                Id = g.Key,
                Total = g.Sum(x => x.Amount)
            })
            .ToDictionaryAsync(x => x.Id, x => x.Total, ct);

        // Mengambil detail riwayat kontribusi.
        var contributions = await _db.GoalContributions
            .AsNoTracking()
            .Where(x => x.UserId == user.Id && ids.Contains(x.SavingsGoalId))
            .OrderByDescending(x => x.ContributionDate)
            .ThenByDescending(x => x.CreatedAtUtc)
            .Select(x => new GoalContributionRowViewModel
            {
                Id = x.Id,
                SavingsGoalId = x.SavingsGoalId,
                WalletName = x.Wallet.Name,
                Amount = x.Amount,
                ContributionDate = x.ContributionDate,
                Note = x.Note,
                CreatedAtUtc = x.CreatedAtUtc
            })
            .ToListAsync(ct);

        var wallets = await _db.Wallets
            .AsNoTracking()
            .Where(x => !x.IsArchived)
            .OrderBy(x => x.Name)
            .ToListAsync(ct);

        var balanceMap = await _walletBalances.GetBalancesAsync(wallets, ct);

        decimal Get(IDictionary<int, decimal> d, int id)
            => d.TryGetValue(id, out var v) ? v : 0m;

        var model = new SavingsGoalsIndexViewModel
        {
            DisplayName = UserDisplayHelper.GetDisplayName(user),
            PreferredTheme = UserDisplayHelper.NormalizeTheme(user.PreferredTheme),
            CurrencyFormat = UserDisplayHelper.NormalizeCurrencyFormat(user.CurrencyFormat),
            AvatarUrl = UserDisplayHelper.GetSafeAvatarUrl(user.AvatarPath),

            UnreadNotificationCount = await _db.Notifications
                .CountAsync(x => x.ReadAtUtc == null, ct),

            Goals = goals.Select(g => new SavingsGoalRowViewModel
            {
                Id = g.Id,
                Name = g.Name,
                GoalType = g.GoalType,
                TargetAmount = g.TargetAmount,
                SavedAmount = Get(totals, g.Id),
                TargetDate = g.TargetDate,
                Notes = g.Notes,
                IsArchived = g.IsArchived
            }).ToList(),

            ArchivedGoals = archivedGoals.Select(g => new SavingsGoalRowViewModel
            {
                Id = g.Id,
                Name = g.Name,
                GoalType = g.GoalType,
                TargetAmount = g.TargetAmount,
                SavedAmount = Get(totals, g.Id),
                TargetDate = g.TargetDate,
                Notes = g.Notes,
                IsArchived = g.IsArchived
            }).ToList(),

            // Menghubungkan riwayat kontribusi ke halaman.
            Contributions = contributions,

            Wallets = wallets.Select(w => new SavingsWalletOptionViewModel
            {
                Id = w.Id,
                Name = w.Name,
                Balance = balanceMap.GetValueOrDefault(w.Id)
            }).ToList()
        };

        model.TotalTarget = model.Goals.Sum(x => x.TargetAmount);
        model.TotalSaved = model.Goals.Sum(x => x.SavedAmount);
        model.ActiveCount = model.Goals.Count;

        return View(model);
    }

    [HttpPost, ValidateAntiForgeryToken]
    public async Task<IActionResult> Save(
        [Bind(Prefix = "GoalForm")] SavingsGoalFormInput input,
        CancellationToken ct)
    {
        var userId = _userManager.GetUserId(User);
        if (userId is null) return Challenge();

        input.Name = input.Name.Trim();
        input.GoalType = Clean(input.GoalType);
        input.Notes = Clean(input.Notes);

        if (input.TargetDate < DateOnly.FromDateTime(DateTime.Today))
            ModelState.AddModelError(
                "GoalForm.TargetDate",
                "Tanggal target tidak boleh di masa lalu.");

        var existing = input.Id.HasValue
            ? await _db.SavingsGoals.SingleOrDefaultAsync(
                x => x.Id == input.Id.Value && x.UserId == userId && !x.IsArchived, ct)
            : null;

        if (input.Id.HasValue && existing is null)
            return NotFound();

        if (!ModelState.IsValid)
        {
            TempData["GoalError"] = "Periksa kembali data target tabungan.";
            return RedirectToAction(nameof(Index));
        }

        var goal = existing ?? new SavingsGoal
        {
            UserId = userId,
            CreatedAtUtc = DateTime.UtcNow
        };

        goal.Name = input.Name;
        goal.GoalType = input.GoalType;
        goal.TargetAmount = input.TargetAmount;
        goal.TargetDate = input.TargetDate;
        goal.Notes = input.Notes;

        if (existing is null)
            _db.SavingsGoals.Add(goal);

        await _db.SaveChangesAsync(ct);

        TempData["GoalSuccess"] = existing is null
            ? "Target tabungan berhasil dibuat."
            : "Target tabungan berhasil diperbarui.";

        return RedirectToAction(nameof(Index));
    }

    [HttpPost, ValidateAntiForgeryToken]
    public async Task<IActionResult> Contribute(
        [Bind(Prefix = "ContributionForm")] GoalContributionFormInput input,
        CancellationToken ct)
    {
        var userId = _userManager.GetUserId(User);
        if (userId is null) return Challenge();

        if (input.ContributionDate > DateOnly.FromDateTime(DateTime.Today))
        {
            ModelState.AddModelError(
                "ContributionForm.ContributionDate",
                "Tanggal setoran tidak boleh di masa depan.");
        }

        await using var transaction =
            await _db.Database.BeginTransactionAsync(
                IsolationLevel.Serializable, ct);

        var goal = await _db.SavingsGoals.SingleOrDefaultAsync(
            x => x.Id == input.SavingsGoalId && !x.IsArchived, ct);

        var wallet = await _db.Wallets.SingleOrDefaultAsync(
            x => x.Id == input.WalletId && !x.IsArchived, ct);

        if (goal is null || wallet is null)
        {
            await transaction.RollbackAsync(ct);
            return NotFound();
        }

        var currentSaved = await _db.GoalContributions
            .Where(x => x.SavingsGoalId == goal.Id)
            .SumAsync(x => (decimal?)x.Amount, ct) ?? 0m;

        if (input.Amount <= 0 ||
            input.Amount > goal.TargetAmount - currentSaved)
        {
            ModelState.AddModelError(
                "ContributionForm.Amount",
                "Nominal setoran harus lebih dari nol dan tidak boleh melebihi sisa target.");
        }

        var balance = await _walletBalances.CalculateBalanceAsync(wallet, ct);

        if (input.Amount > balance)
        {
            ModelState.AddModelError(
                "ContributionForm.Amount",
                $"Saldo rekening tidak mencukupi. Saldo tersedia Rp {balance:N0}.");
        }

        if (!ModelState.IsValid)
        {
            await transaction.RollbackAsync(ct);
            TempData["GoalError"] =
                "Setoran gagal. Periksa nominal dan saldo rekening.";
            return RedirectToAction(nameof(Index));
        }

        _db.GoalContributions.Add(new GoalContribution
        {
            UserId = userId,
            SavingsGoalId = goal.Id,
            WalletId = wallet.Id,
            Amount = input.Amount,
            ContributionDate = input.ContributionDate,
            Note = Clean(input.Note),
            CreatedAtUtc = DateTime.UtcNow
        });

        try
        {
            await _db.SaveChangesAsync(ct);
            await transaction.CommitAsync(ct);
        }
        catch (DbUpdateException ex)
        {
            await transaction.RollbackAsync(ct);
            _logger.LogWarning(ex, "Gagal menyimpan setoran target tabungan untuk pengguna {UserId}.", userId);
            TempData["GoalError"] = "Setoran belum dapat disimpan. Silakan coba kembali.";
            return RedirectToAction(nameof(Index));
        }

        TempData["GoalSuccess"] =
            $"Setoran {input.Amount:N0} berhasil ditambahkan ke target {goal.Name}. Saldo rekening telah diperbarui.";

        return RedirectToAction(nameof(Index));
    }

    [HttpPost, ValidateAntiForgeryToken]
    public async Task<IActionResult> DeleteContribution(int id, CancellationToken ct)
    {
        var userId = _userManager.GetUserId(User);
        if (userId is null) return Challenge();

        var contribution = await _db.GoalContributions
            .Include(x => x.SavingsGoal)
            .SingleOrDefaultAsync(x => x.Id == id && x.UserId == userId, ct);

        if (contribution is null)
            return NotFound();

        if (contribution.SavingsGoal.IsArchived)
        {
            TempData["GoalError"] = "Pulihkan target terlebih dahulu sebelum menghapus riwayat setoran.";
            return RedirectToAction(nameof(Index));
        }

        _db.GoalContributions.Remove(contribution);
        await _db.SaveChangesAsync(ct);

        TempData["GoalSuccess"] = "Setoran dihapus dan progres target serta saldo rekening diperbarui.";
        return RedirectToAction(nameof(Index));
    }

    [HttpPost, ValidateAntiForgeryToken]
    public async Task<IActionResult> Delete(int id, CancellationToken ct)
    {
        var userId = _userManager.GetUserId(User);
        if (userId is null) return Challenge();

        var goal = await _db.SavingsGoals.SingleOrDefaultAsync(
            x => x.Id == id && x.UserId == userId, ct);

        if (goal is null)
            return NotFound();

        if (await _db.GoalContributions.AnyAsync(
            x => x.SavingsGoalId == id, ct))
        {
            TempData["GoalError"] =
                "Target memiliki riwayat setoran. Arsipkan atau biarkan sebagai riwayat; setoran tidak akan dihapus otomatis.";

            return RedirectToAction(nameof(Index));
        }

        _db.SavingsGoals.Remove(goal);
        await _db.SaveChangesAsync(ct);

        TempData["GoalSuccess"] =
            "Target tabungan berhasil dihapus.";

        return RedirectToAction(nameof(Index));
    }

    [HttpPost, ValidateAntiForgeryToken]
    public async Task<IActionResult> Archive(int id, CancellationToken ct)
    {
        var userId = _userManager.GetUserId(User);
        if (userId is null) return Challenge();

        var goal = await _db.SavingsGoals.SingleOrDefaultAsync(
            x => x.Id == id && x.UserId == userId, ct);

        if (goal is null)
            return NotFound();

        if (!goal.IsArchived)
        {
            goal.IsArchived = true;
            await _db.SaveChangesAsync(ct);
            TempData["GoalSuccess"] =
                $"Target \"{goal.Name}\" berhasil diarsipkan. Riwayat setoran tetap tersimpan.";
        }

        return RedirectToAction(nameof(Index));
    }

    [HttpPost, ValidateAntiForgeryToken]
    public async Task<IActionResult> Restore(int id, CancellationToken ct)
    {
        var userId = _userManager.GetUserId(User);
        if (userId is null) return Challenge();

        var goal = await _db.SavingsGoals.SingleOrDefaultAsync(
            x => x.Id == id && x.UserId == userId, ct);

        if (goal is null)
            return NotFound();

        if (goal.IsArchived)
        {
            goal.IsArchived = false;
            await _db.SaveChangesAsync(ct);
            TempData["GoalSuccess"] =
                $"Target \"{goal.Name}\" berhasil dipulihkan.";
        }

        return RedirectToAction(nameof(Index));
    }

    [HttpPost]
    [ValidateAntiForgeryToken]
    public async Task<IActionResult> SetTheme(string theme, CancellationToken ct)
    {
        if (theme is not ("light" or "dark"))
            return BadRequest();

        var user = await _userManager.GetUserAsync(User);
        if (user is null)
            return Challenge();

        user.PreferredTheme = theme;
        var result = await _userManager.UpdateAsync(user);

        if (!result.Succeeded)
        {
            _logger.LogWarning(
                "Gagal memperbarui tema untuk pengguna {UserId}: {Errors}",
                user.Id,
                string.Join("; ", result.Errors.Select(error => error.Description)));

            TempData["GoalError"] = "Preferensi tema belum berhasil disimpan.";
        }

        return RedirectToAction(nameof(Index));
    }

    private static string? Clean(string? value)
        => string.IsNullOrWhiteSpace(value) ? null : value.Trim();
}
