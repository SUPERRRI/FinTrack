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
public sealed class BillRemindersController : Controller
{
    private readonly FinTrackDbContext _db;
    private readonly UserManager<ApplicationUser> _userManager;
    private readonly IWalletBalanceService _walletBalances;
    private readonly ILogger<BillRemindersController> _logger;

    public BillRemindersController(
        FinTrackDbContext db,
        UserManager<ApplicationUser> userManager,
        IWalletBalanceService walletBalances,
        ILogger<BillRemindersController> logger)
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

        var bills = await _db.BillReminders.AsNoTracking()
            .Where(x => x.UserId == user.Id)
            .OrderBy(x => x.DueDate).ThenByDescending(x => x.CreatedAtUtc)
            .Select(x => new BillReminderRowViewModel
            {
                Id = x.Id, Name = x.Name, CategoryName = x.CategoryName, WalletName = x.Wallet.Name,
                Amount = x.Amount, WalletId = x.WalletId, DueDate = x.DueDate, ReminderDaysBefore = x.ReminderDaysBefore,
                IsReminderEnabled = x.IsReminderEnabled, Status = x.Status, PaidAtUtc = x.PaidAtUtc,
                Note = x.Note, IsRecurring = x.IsRecurring, RecurrenceFrequency = x.RecurrenceFrequency, RecurrenceEndDate = x.RecurrenceEndDate,
                IsArchived = x.IsArchived
            }).ToListAsync(ct);

        var wallets = await _db.Wallets.AsNoTracking().Where(x => !x.IsArchived)
            .OrderBy(x => x.Name).ToListAsync(ct);
        var balanceMap = await _walletBalances.GetBalancesAsync(wallets, ct);

        var model = new BillRemindersIndexViewModel
        {
            DisplayName = UserDisplayHelper.GetDisplayName(user),
            PreferredTheme = UserDisplayHelper.NormalizeTheme(user.PreferredTheme),
            CurrencyFormat = UserDisplayHelper.NormalizeCurrencyFormat(user.CurrencyFormat),
            AvatarUrl = UserDisplayHelper.GetSafeAvatarUrl(user.AvatarPath),
            UnreadNotificationCount = await _db.Notifications.CountAsync(x => x.ReadAtUtc == null, ct),
            Bills = bills.Where(x => !x.IsArchived).ToList(),
            ArchivedBills = bills.Where(x => x.IsArchived).ToList(),
            Wallets = wallets.Select(w => new BillWalletOptionViewModel
            {
                Id = w.Id,
                Name = w.Name,
                Balance = balanceMap.GetValueOrDefault(w.Id)
            }).ToList()
        };
        return View(model);
    }

    [HttpPost, ValidateAntiForgeryToken]
    public async Task<IActionResult> Save([Bind(Prefix = "BillForm")] BillReminderFormInput input, CancellationToken ct)
    {
        var userId = _userManager.GetUserId(User);
        if (userId is null) return Challenge();
        input.Name = input.Name?.Trim() ?? string.Empty;
        input.CategoryName = Clean(input.CategoryName);
        input.Note = Clean(input.Note);

        if (input.DueDate == default) ModelState.AddModelError("BillForm.DueDate", "Tanggal jatuh tempo wajib diisi.");
        if (input.IsRecurring && input.RecurrenceFrequency is null) ModelState.AddModelError("BillForm.RecurrenceFrequency", "Pilih frekuensi tagihan berulang.");
        if (!input.IsRecurring) input.RecurrenceFrequency = null;
        if (input.RecurrenceEndDate.HasValue && input.RecurrenceEndDate.Value < input.DueDate)
            ModelState.AddModelError("BillForm.RecurrenceEndDate", "Tanggal akhir pengulangan tidak boleh sebelum jatuh tempo pertama.");

        var wallet = await _db.Wallets.SingleOrDefaultAsync(x => x.Id == input.WalletId && !x.IsArchived, ct);
        if (wallet is null) ModelState.AddModelError("BillForm.WalletId", "Pilih rekening aktif yang valid.");
        var existing = input.Id.HasValue
            ? await _db.BillReminders.SingleOrDefaultAsync(x => x.Id == input.Id.Value && x.UserId == userId && !x.IsArchived, ct)
            : null;
        if (input.Id.HasValue && existing is null) return NotFound();
        if (existing is not null && existing.Status != BillStatus.Pending)
            ModelState.AddModelError(string.Empty, "Hanya tagihan yang belum dibayar atau dibatalkan yang dapat diedit.");

        if (!ModelState.IsValid) { TempData["BillError"] = "Periksa kembali data tagihan."; return RedirectToAction(nameof(Index)); }

        var bill = existing ?? new BillReminder { UserId = userId, CreatedAtUtc = DateTime.UtcNow, Status = BillStatus.Pending };
        bill.Name = input.Name; bill.CategoryName = input.CategoryName; bill.WalletId = wallet!.Id;
        bill.Amount = input.Amount; bill.DueDate = input.DueDate; bill.ReminderDaysBefore = input.ReminderDaysBefore;
        bill.IsReminderEnabled = input.IsReminderEnabled; bill.Note = input.Note;
        bill.IsRecurring = input.IsRecurring; bill.RecurrenceFrequency = input.RecurrenceFrequency;
        bill.RecurrenceEndDate = input.IsRecurring ? input.RecurrenceEndDate : null;
        if (input.IsRecurring && bill.RecurrenceGroupId is null) bill.RecurrenceGroupId = Guid.NewGuid();
        if (existing is null) _db.BillReminders.Add(bill);
        await _db.SaveChangesAsync(ct);
        TempData["BillSuccess"] = existing is null ? "Tagihan berhasil ditambahkan." : "Tagihan berhasil diperbarui.";
        return RedirectToAction(nameof(Index));
    }

    [HttpPost, ValidateAntiForgeryToken]
    public async Task<IActionResult> MarkPaid(int id, CancellationToken ct)
    {
        var userId = _userManager.GetUserId(User);
        if (userId is null) return Challenge();
        await using var tx = await _db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
        var bill = await _db.BillReminders.SingleOrDefaultAsync(x => x.Id == id && x.UserId == userId && !x.IsArchived, ct);
        if (bill is null)
        {
            await tx.RollbackAsync(ct);
            return NotFound();
        }
        if (bill.Status != BillStatus.Pending)
        {
            await tx.RollbackAsync(ct);
            TempData["BillError"] = "Tagihan ini bukan tagihan yang masih menunggu pembayaran.";
            return RedirectToAction(nameof(Index));
        }
        var wallet = await _db.Wallets.SingleOrDefaultAsync(x => x.Id == bill.WalletId && !x.IsArchived, ct);
        if (wallet is null)
        {
            await tx.RollbackAsync(ct);
            TempData["BillError"] = "Rekening tagihan sudah tidak aktif. Pulihkan rekening terlebih dahulu.";
            return RedirectToAction(nameof(Index));
        }

        // Hitung saldo dengan rumus yang sama seperti halaman Rekening.
        // Transaksi Serializable menjaga pemeriksaan dan pencatatan pembayaran
        // dalam satu unit kerja agar saldo tidak dibelanjakan dua kali secara bersamaan.
        var availableBalance = await _walletBalances.CalculateBalanceAsync(wallet, ct);
        if (bill.Amount > availableBalance)
        {
            await tx.RollbackAsync(ct);
            TempData["BillError"] =
                $"Saldo tidak mencukupi untuk membayar {bill.Name}. Saldo tersedia {availableBalance:N0}, sedangkan tagihan sebesar {bill.Amount:N0}.";
            return RedirectToAction(nameof(Index));
        }

        try
        {
            var category = await _db.Categories.SingleOrDefaultAsync(x => x.Name == "Tagihan" && x.Type == CategoryType.Expense, ct);
            if (category is null)
            {
                category = new Category { UserId = userId, Name = "Tagihan", Type = CategoryType.Expense, Icon = "bi-receipt", Color = "#8b7cf6", IsDefault = true };
                _db.Categories.Add(category);
                await _db.SaveChangesAsync(ct);
            }

            var paidAt = DateTime.UtcNow;
            var payment = new FinancialTransaction
            {
                UserId = userId, CreatedAtUtc = paidAt, Type = TransactionType.Expense,
                WalletId = wallet.Id, CategoryId = category.Id, Name = bill.Name,
                Note = string.IsNullOrWhiteSpace(bill.Note) ? "Pembayaran tagihan" : $"Pembayaran tagihan · {bill.Note}",
                Amount = bill.Amount, TransactionDate = DateOnly.FromDateTime(DateTime.Today), BillReminderId = bill.Id
            };
            _db.Transactions.Add(payment);
            bill.Status = BillStatus.Paid;
            bill.PaidAtUtc = paidAt;
            await _db.SaveChangesAsync(ct);
            bill.LinkedTransactionId = payment.Id;

            var unreadBillNotifications = await _db.Notifications
                .Where(n => n.Type == NotificationType.BillReminder
                    && n.RelatedEntityType == "BillReminder"
                    && n.RelatedEntityId == bill.Id
                    && n.ReadAtUtc == null)
                .ToListAsync(ct);
            foreach (var notification in unreadBillNotifications)
                notification.ReadAtUtc = paidAt;

            if (bill.IsRecurring && bill.RecurrenceFrequency.HasValue && bill.RecurrenceGroupId.HasValue)
            {
                var nextDue = NextDate(bill.DueDate, bill.RecurrenceFrequency.Value);
                var withinEndDate = !bill.RecurrenceEndDate.HasValue || nextDue <= bill.RecurrenceEndDate.Value;
                var alreadyExists = await _db.BillReminders.AnyAsync(x => x.RecurrenceGroupId == bill.RecurrenceGroupId && x.DueDate == nextDue, ct);
                if (withinEndDate && !alreadyExists)
                {
                    _db.BillReminders.Add(new BillReminder
                    {
                        UserId = userId, CreatedAtUtc = DateTime.UtcNow, Name = bill.Name, CategoryName = bill.CategoryName,
                        WalletId = bill.WalletId, Amount = bill.Amount, DueDate = nextDue,
                        ReminderDaysBefore = bill.ReminderDaysBefore, IsReminderEnabled = bill.IsReminderEnabled,
                        Status = BillStatus.Pending, Note = bill.Note, IsRecurring = true,
                        RecurrenceFrequency = bill.RecurrenceFrequency, RecurrenceEndDate = bill.RecurrenceEndDate,
                        RecurrenceGroupId = bill.RecurrenceGroupId
                    });
                }
            }
            await _db.SaveChangesAsync(ct);
            await tx.CommitAsync(ct);
            TempData["BillSuccess"] = $"Tagihan {bill.Name} ditandai lunas dan pengeluaran tercatat. Saldo rekening diperbarui.";
        }
        catch (DbUpdateException ex)
        {
            await tx.RollbackAsync(ct);
            _logger.LogWarning(ex, "Gagal memproses pelunasan tagihan {BillId} untuk pengguna {UserId}.", id, userId);
            TempData["BillError"] = "Pembayaran tagihan belum dapat diproses. Silakan coba kembali.";
        }

        return RedirectToAction(nameof(Index));
    }

    [HttpPost, ValidateAntiForgeryToken]
    public async Task<IActionResult> UnmarkPaid(int id, CancellationToken ct)
    {
        var userId = _userManager.GetUserId(User);
        if (userId is null) return Challenge();

        await using var tx = await _db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
        var bill = await _db.BillReminders.SingleOrDefaultAsync(x => x.Id == id && x.UserId == userId && !x.IsArchived, ct);
        if (bill is null)
        {
            await tx.RollbackAsync(ct);
            return NotFound();
        }
        if (bill.Status != BillStatus.Paid)
        {
            await tx.RollbackAsync(ct);
            TempData["BillError"] = "Hanya tagihan berstatus lunas yang dapat dibatalkan pelunasannya.";
            return RedirectToAction(nameof(Index));
        }

        try
        {
            var linkedTransaction = bill.LinkedTransactionId.HasValue
                ? await _db.Transactions.SingleOrDefaultAsync(x => x.Id == bill.LinkedTransactionId.Value, ct)
                : await _db.Transactions.FirstOrDefaultAsync(x => x.BillReminderId == bill.Id, ct);

            if (linkedTransaction is not null)
                _db.Transactions.Remove(linkedTransaction);

            bill.Status = BillStatus.Pending;
            bill.PaidAtUtc = null;
            bill.LinkedTransactionId = null;

            await _db.SaveChangesAsync(ct);
            await tx.CommitAsync(ct);
            TempData["BillSuccess"] = $"Status lunas tagihan {bill.Name} dibatalkan dan transaksi terkait telah dihapus. Saldo rekening diperbarui.";
        }
        catch (DbUpdateException ex)
        {
            await tx.RollbackAsync(ct);
            _logger.LogWarning(ex, "Gagal membatalkan pelunasan tagihan {BillId} untuk pengguna {UserId}.", id, userId);
            TempData["BillError"] = "Pembatalan pelunasan belum dapat diproses. Silakan coba kembali.";
        }

        return RedirectToAction(nameof(Index));
    }

    [HttpPost, ValidateAntiForgeryToken]
    public async Task<IActionResult> Cancel(int id, CancellationToken ct)
    {
        var bill = await _db.BillReminders.SingleOrDefaultAsync(x => x.Id == id && !x.IsArchived, ct);
        if (bill is null) return NotFound();
        if (bill.Status != BillStatus.Pending) { TempData["BillError"] = "Hanya tagihan tertunda yang dapat dibatalkan."; return RedirectToAction(nameof(Index)); }
        bill.Status = BillStatus.Cancelled;
        await _db.SaveChangesAsync(ct);
        TempData["BillSuccess"] = "Tagihan berhasil dibatalkan.";
        return RedirectToAction(nameof(Index));
    }

    [HttpPost, ValidateAntiForgeryToken]
    public async Task<IActionResult> Archive(int id, CancellationToken ct)
    {
        var bill = await _db.BillReminders.SingleOrDefaultAsync(x => x.Id == id && !x.IsArchived, ct);
        if (bill is null) return NotFound();
        bill.IsArchived = true;
        await _db.SaveChangesAsync(ct);
        TempData["BillSuccess"] = "Tagihan dipindahkan ke arsip.";
        return RedirectToAction(nameof(Index));
    }

    [HttpPost, ValidateAntiForgeryToken]
    public async Task<IActionResult> Restore(int id, CancellationToken ct)
    {
        var bill = await _db.BillReminders.SingleOrDefaultAsync(x => x.Id == id && x.IsArchived, ct);
        if (bill is null) return NotFound();
        bill.IsArchived = false;
        await _db.SaveChangesAsync(ct);
        TempData["BillSuccess"] = "Tagihan berhasil dipulihkan.";
        return RedirectToAction(nameof(Index));
    }

    [HttpPost, ValidateAntiForgeryToken]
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
            TempData["BillError"] = "Preferensi tema belum berhasil disimpan.";
        }

        return RedirectToAction(nameof(Index));
    }

    private static DateOnly NextDate(DateOnly date, RecurrenceFrequency frequency) => frequency switch
    {
        RecurrenceFrequency.Daily => date.AddDays(1),
        RecurrenceFrequency.Weekly => date.AddDays(7),
        RecurrenceFrequency.Monthly => NextMonthlyDate(date),
        RecurrenceFrequency.Yearly => date.AddYears(1),
        _ => NextMonthlyDate(date)
    };

    private static DateOnly NextMonthlyDate(DateOnly date)
    {
        var next = date.AddMonths(1);
        if (date.Day == DateTime.DaysInMonth(date.Year, date.Month))
            return new DateOnly(next.Year, next.Month, DateTime.DaysInMonth(next.Year, next.Month));

        return next;
    }
    private static string? Clean(string? value) => string.IsNullOrWhiteSpace(value) ? null : value.Trim();
}
