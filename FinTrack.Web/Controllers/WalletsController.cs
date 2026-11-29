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
public sealed class WalletsController : Controller
{
    private readonly FinTrackDbContext _db;
    private readonly UserManager<ApplicationUser> _userManager;
    private readonly IWalletBalanceService _walletBalances;
    private readonly ILogger<WalletsController> _logger;

    public WalletsController(
        FinTrackDbContext db,
        UserManager<ApplicationUser> userManager,
        IWalletBalanceService walletBalances,
        ILogger<WalletsController> logger)
    {
        _db = db;
        _userManager = userManager;
        _walletBalances = walletBalances;
        _logger = logger;
    }

    [HttpGet]
    public async Task<IActionResult> Index(CancellationToken cancellationToken)
    {
        var model = await BuildIndexViewModelAsync(cancellationToken);
        return View(model);
    }

    [HttpPost]
    [ValidateAntiForgeryToken]
    public async Task<IActionResult> Save(
        [Bind(Prefix = "WalletForm")] WalletFormInput input,
        CancellationToken cancellationToken)
    {
        var userId = _userManager.GetUserId(User);
        if (string.IsNullOrWhiteSpace(userId)) return Challenge();

        input.Name = input.Name?.Trim() ?? string.Empty;
        input.ProviderName = NormalizeOptional(input.ProviderName);
        input.LastFourDigits = NormalizeOptional(input.LastFourDigits);
        input.Notes = NormalizeOptional(input.Notes);

        if (input.Name.Length < 2)
            ModelState.AddModelError("WalletForm.Name", "Nama rekening minimal 2 karakter.");

        if (!Enum.IsDefined(input.Type))
            ModelState.AddModelError("WalletForm.Type", "Jenis rekening tidak valid.");

        if (ModelState.IsValid)
        {
            var duplicateName = await _db.Wallets.AnyAsync(
                wallet => wallet.Id != (input.Id ?? 0) && wallet.Name == input.Name,
                cancellationToken);

            if (duplicateName)
                ModelState.AddModelError("WalletForm.Name", "Nama rekening sudah digunakan. Pilih nama lain.");
        }

        if (!ModelState.IsValid)
            return await ReturnIndexWithWalletModalAsync(input, cancellationToken);

        Wallet walletEntity;
        var isNew = !input.Id.HasValue;
        await using var dbTransaction = !isNew
            ? await _db.Database.BeginTransactionAsync(IsolationLevel.Serializable, cancellationToken)
            : null;

        if (isNew)
        {
            walletEntity = new Wallet
            {
                UserId = userId,
                CreatedAtUtc = DateTime.UtcNow
            };
            _db.Wallets.Add(walletEntity);
        }
        else
        {
            var walletId = input.Id.GetValueOrDefault();
            var existingWallet = await _db.Wallets.SingleOrDefaultAsync(
                item => item.Id == walletId,
                cancellationToken);
            if (existingWallet is null)
            {
                if (dbTransaction is not null) await dbTransaction.RollbackAsync(cancellationToken);
                return NotFound();
            }
            walletEntity = existingWallet;

            if (walletEntity.IsArchived)
            {
                if (dbTransaction is not null) await dbTransaction.RollbackAsync(cancellationToken);
                TempData["WalletError"] = "Rekening yang sudah diarsipkan tidak dapat diedit. Pulihkan rekening terlebih dahulu.";
                return RedirectToAction(nameof(Index));
            }

            var initialBalanceDelta = input.InitialBalance - walletEntity.InitialBalance;
            if (initialBalanceDelta < 0m)
            {
                var check = await _walletBalances.ValidateBalanceChangeAsync(walletEntity, initialBalanceDelta, cancellationToken);
                if (!check.IsValid)
                {
                    if (dbTransaction is not null) await dbTransaction.RollbackAsync(cancellationToken);
                    ModelState.AddModelError("WalletForm.InitialBalance",
                        $"Saldo awal tidak dapat dikurangi karena akan membuat saldo akhir {walletEntity.Name} negatif (proyeksi saldo {check.ProjectedBalance:N0}).");
                    return await ReturnIndexWithWalletModalAsync(input, cancellationToken);
                }
            }
        }

        walletEntity.Name = input.Name;
        walletEntity.Type = input.Type;
        walletEntity.InitialBalance = input.InitialBalance;
        walletEntity.ProviderName = input.ProviderName;
        walletEntity.LastFourDigits = input.LastFourDigits;
        walletEntity.Notes = input.Notes;

        try
        {
            await _db.SaveChangesAsync(cancellationToken);
            if (dbTransaction is not null) await dbTransaction.CommitAsync(cancellationToken);
            TempData["WalletSuccess"] = isNew
                ? $"Rekening {walletEntity.Name} berhasil ditambahkan."
                : $"Rekening {walletEntity.Name} berhasil diperbarui. Saldo dihitung ulang dari saldo awal, transaksi, dan transfer.";
        }
        catch (DbUpdateException exception)
        {
            if (dbTransaction is not null) await dbTransaction.RollbackAsync(cancellationToken);
            _logger.LogWarning(exception, "Gagal menyimpan rekening untuk pengguna {UserId}.", userId);
            ModelState.AddModelError("WalletForm.Name", "Rekening belum dapat disimpan. Pastikan nama rekening belum digunakan.");
            return await ReturnIndexWithWalletModalAsync(input, cancellationToken);
        }

        return RedirectToAction(nameof(Index));
    }

    [HttpPost]
    [ValidateAntiForgeryToken]
    public async Task<IActionResult> Delete(int id, CancellationToken cancellationToken)
    {
        var wallet = await _db.Wallets.SingleOrDefaultAsync(item => item.Id == id, cancellationToken);
        if (wallet is null) return NotFound();

        var hasTransactions = await _db.Transactions.AnyAsync(item => item.WalletId == id, cancellationToken);
        var hasTransfers = await _db.Transfers.AnyAsync(
            item => item.FromWalletId == id || item.ToWalletId == id,
            cancellationToken);
        var hasBills = await _db.BillReminders.AnyAsync(item => item.WalletId == id, cancellationToken);
        var hasRecurringTemplates = await _db.RecurringTransactionTemplates.AnyAsync(item => item.WalletId == id, cancellationToken);
        var hasGoalContributions = await _db.GoalContributions.AnyAsync(item => item.WalletId == id, cancellationToken);
        var hasHistory = hasTransactions || hasTransfers || hasBills || hasRecurringTemplates || hasGoalContributions;

        if (hasHistory)
        {
            if (!wallet.IsArchived)
            {
                wallet.IsArchived = true;
                await _db.SaveChangesAsync(cancellationToken);
                TempData["WalletInfo"] = $"Rekening {wallet.Name} diarsipkan. Riwayat transaksi, transfer, tagihan, dan jadwal berulang tetap aman.";
            }
            else
            {
                TempData["WalletError"] = "Rekening masih memiliki riwayat keuangan sehingga tidak dapat dihapus permanen. Riwayat tersebut dipertahankan untuk menjaga laporan.";
            }
        }
        else
        {
            _db.Wallets.Remove(wallet);
            await _db.SaveChangesAsync(cancellationToken);
            TempData["WalletSuccess"] = $"Rekening {wallet.Name} berhasil dihapus.";
        }

        return RedirectToAction(nameof(Index));
    }

    [HttpPost]
    [ValidateAntiForgeryToken]
    public async Task<IActionResult> Restore(int id, CancellationToken cancellationToken)
    {
        var wallet = await _db.Wallets.SingleOrDefaultAsync(item => item.Id == id, cancellationToken);
        if (wallet is null) return NotFound();

        wallet.IsArchived = false;
        await _db.SaveChangesAsync(cancellationToken);
        TempData["WalletSuccess"] = $"Rekening {wallet.Name} berhasil dipulihkan.";
        return RedirectToAction(nameof(Index));
    }

    [HttpPost]
    [ValidateAntiForgeryToken]
    public async Task<IActionResult> Transfer(
        [Bind(Prefix = "TransferForm")] TransferFormInput input,
        CancellationToken cancellationToken)
    {
        var userId = _userManager.GetUserId(User);
        if (string.IsNullOrWhiteSpace(userId)) return Challenge();

        input.Note = NormalizeOptional(input.Note);
        if (input.FromWalletId == input.ToWalletId)
            ModelState.AddModelError("TransferForm.ToWalletId", "Rekening asal dan tujuan harus berbeda.");

        var today = DateOnly.FromDateTime(DateTime.Today);
        if (input.TransferDate == default)
            ModelState.AddModelError("TransferForm.TransferDate", "Tanggal transfer wajib diisi.");
        else if (input.TransferDate > today)
            ModelState.AddModelError("TransferForm.TransferDate", "Tanggal transfer tidak boleh di masa depan.");

        if (!ModelState.IsValid)
            return await ReturnIndexWithTransferModalAsync(input, cancellationToken);

        try
        {
            // Serializable prevents two concurrent transfers from spending the same available balance.
            await using var transaction = await _db.Database.BeginTransactionAsync(IsolationLevel.Serializable, cancellationToken);

            var fromWallet = await _db.Wallets.SingleOrDefaultAsync(
                wallet => wallet.Id == input.FromWalletId && !wallet.IsArchived,
                cancellationToken);
            var toWallet = await _db.Wallets.SingleOrDefaultAsync(
                wallet => wallet.Id == input.ToWalletId && !wallet.IsArchived,
                cancellationToken);

            if (fromWallet is null || toWallet is null)
            {
                await transaction.RollbackAsync(cancellationToken);
                ModelState.AddModelError(string.Empty, "Rekening asal atau tujuan tidak ditemukan, sudah diarsipkan, atau bukan milik akun ini.");
                return await ReturnIndexWithTransferModalAsync(input, cancellationToken);
            }

            var availableBalance = await _walletBalances.CalculateBalanceAsync(fromWallet, cancellationToken);
            if (input.Amount > availableBalance)
            {
                await transaction.RollbackAsync(cancellationToken);
                ModelState.AddModelError("TransferForm.Amount", $"Saldo {fromWallet.Name} tidak mencukupi. Saldo tersedia {availableBalance:N0}.");
                return await ReturnIndexWithTransferModalAsync(input, cancellationToken);
            }

            _db.Transfers.Add(new WalletTransfer
            {
                UserId = userId,
                FromWalletId = fromWallet.Id,
                ToWalletId = toWallet.Id,
                Amount = input.Amount,
                TransferDate = input.TransferDate,
                Note = input.Note,
                CreatedAtUtc = DateTime.UtcNow
            });

            await _db.SaveChangesAsync(cancellationToken);
            await transaction.CommitAsync(cancellationToken);

            TempData["WalletSuccess"] = $"Transfer {input.Amount:N0} dari {fromWallet.Name} ke {toWallet.Name} berhasil dicatat.";
            return RedirectToAction(nameof(Index));
        }
        catch (DbUpdateException exception)
        {
            _logger.LogError(exception, "Gagal menyimpan transfer untuk pengguna {UserId}.", userId);
            TempData["WalletError"] = "Transfer belum berhasil disimpan. Silakan periksa rekening dan coba kembali.";
            return RedirectToAction(nameof(Index));
        }
        catch (Exception exception) when (exception is not OperationCanceledException)
        {
            _logger.LogError(exception, "Terjadi kesalahan saat memproses transfer untuk pengguna {UserId}.", userId);
            TempData["WalletError"] = "Terjadi kesalahan saat memproses transfer. Tidak ada perubahan saldo yang disimpan.";
            return RedirectToAction(nameof(Index));
        }
    }

    [HttpPost]
    [ValidateAntiForgeryToken]
    public async Task<IActionResult> DeleteTransfer(int id, CancellationToken cancellationToken)
    {
        await using var dbTransaction = await _db.Database.BeginTransactionAsync(IsolationLevel.Serializable, cancellationToken);
        var transfer = await _db.Transfers
            .Include(item => item.ToWallet)
            .SingleOrDefaultAsync(item => item.Id == id, cancellationToken);
        if (transfer is null)
        {
            await dbTransaction.RollbackAsync(cancellationToken);
            return NotFound();
        }

        var check = await _walletBalances.ValidateBalanceChangeAsync(transfer.ToWallet, -transfer.Amount, cancellationToken);
        if (!check.IsValid)
        {
            await dbTransaction.RollbackAsync(cancellationToken);
            TempData["WalletError"] =
                $"Transfer ke {transfer.ToWallet.Name} tidak dapat dihapus karena saldo sudah terpakai (proyeksi saldo {check.ProjectedBalance:N0}).";
            return RedirectToAction(nameof(Index));
        }

        _db.Transfers.Remove(transfer);
        await _db.SaveChangesAsync(cancellationToken);
        await dbTransaction.CommitAsync(cancellationToken);
        TempData["WalletInfo"] = "Riwayat transfer dihapus. Saldo rekening terkait dihitung ulang dari transaksi dan transfer yang tersisa.";
        return RedirectToAction(nameof(Index));
    }

    [HttpPost]
    [ValidateAntiForgeryToken]
    public async Task<IActionResult> SetTheme(string theme, CancellationToken cancellationToken)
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
            TempData["WalletError"] = "Preferensi tema belum berhasil disimpan.";
        }

        return RedirectToAction(nameof(Index));
    }

    private async Task<IActionResult> ReturnIndexWithWalletModalAsync(WalletFormInput input, CancellationToken cancellationToken)
    {
        var model = await BuildIndexViewModelAsync(cancellationToken);
        model.WalletForm = input;
        model.OpenModal = "walletModal";
        return View("Index", model);
    }

    private async Task<IActionResult> ReturnIndexWithTransferModalAsync(TransferFormInput input, CancellationToken cancellationToken)
    {
        var model = await BuildIndexViewModelAsync(cancellationToken);
        model.TransferForm = input;
        model.OpenModal = "transferModal";
        return View("Index", model);
    }

    private async Task<WalletsIndexViewModel> BuildIndexViewModelAsync(CancellationToken cancellationToken)
    {
        var user = await _userManager.GetUserAsync(User);
        if (user is null) throw new InvalidOperationException("Pengguna yang sedang login tidak ditemukan.");

        var model = new WalletsIndexViewModel
        {
            DisplayName = UserDisplayHelper.GetDisplayName(user),
            Email = user.Email ?? string.Empty,
            AvatarUrl = UserDisplayHelper.GetSafeAvatarUrl(user.AvatarPath),
            PreferredTheme = UserDisplayHelper.NormalizeTheme(user.PreferredTheme),
            CurrencyFormat = UserDisplayHelper.NormalizeCurrencyFormat(user.CurrencyFormat),
            DatabaseConnected = await _db.Database.CanConnectAsync(cancellationToken)
        };

        if (!model.DatabaseConnected) return model;

        var wallets = await _db.Wallets.AsNoTracking()
            .OrderBy(wallet => wallet.IsArchived)
            .ThenBy(wallet => wallet.Name)
            .ToListAsync(cancellationToken);

        var balances = await _walletBalances.GetBalancesAsync(wallets, cancellationToken);
        var historyCounts = await _walletBalances.GetHistoryCountsAsync(cancellationToken);

        foreach (var wallet in wallets)
        {
            var counts = historyCounts.GetValueOrDefault(wallet.Id)
                ?? new WalletHistoryCounts(0, 0, 0, 0, 0);
            var currentBalance = balances.GetValueOrDefault(wallet.Id);
            var typeMeta = GetWalletTypeMeta(wallet.Type);

            var card = new WalletCardViewModel
            {
                Id = wallet.Id,
                Name = wallet.Name,
                Type = wallet.Type,
                TypeLabel = typeMeta.Label,
                TypeDetail = typeMeta.Detail,
                IconClass = typeMeta.Icon,
                CardClass = typeMeta.CardClass,
                InitialBalance = wallet.InitialBalance,
                CurrentBalance = currentBalance,
                ProviderName = wallet.ProviderName,
                LastFourDigits = wallet.LastFourDigits,
                Notes = wallet.Notes,
                IsArchived = wallet.IsArchived,
                TransactionCount = counts.Transactions,
                TransferCount = counts.Transfers,
                BillCount = counts.Bills,
                RecurringCount = counts.RecurringTemplates,
                HasHistory = counts.HasAny
            };

            if (wallet.IsArchived)
                model.ArchivedWallets.Add(card);
            else
            {
                model.ActiveWallets.Add(card);
                model.TotalBalance += currentBalance;
            }
        }

        model.ActiveWalletCount = model.ActiveWallets.Count;
        model.TransferWalletOptions = model.ActiveWallets
            .Select(wallet => new WalletSelectOptionViewModel
            {
                Id = wallet.Id,
                Name = wallet.Name,
                CurrentBalance = wallet.CurrentBalance
            })
            .ToList();

        var today = DateOnly.FromDateTime(DateTime.Today);
        var monthStart = new DateOnly(today.Year, today.Month, 1);
        var nextMonthStart = monthStart.AddMonths(1);
        var currentMonthTransfers = _db.Transfers.AsNoTracking()
            .Where(item => item.TransferDate >= monthStart && item.TransferDate < nextMonthStart);
        model.MonthlyTransferCount = await currentMonthTransfers.CountAsync(cancellationToken);
        model.MonthlyTransferTotal = await currentMonthTransfers
            .SumAsync(item => (decimal?)item.Amount, cancellationToken) ?? 0m;

        var transferRows = await _db.Transfers.AsNoTracking()
            .Include(item => item.FromWallet)
            .Include(item => item.ToWallet)
            .OrderByDescending(item => item.TransferDate)
            .ThenByDescending(item => item.CreatedAtUtc)
            .Take(25)
            .ToListAsync(cancellationToken);

        model.Transfers = transferRows.Select(item => new WalletTransferRowViewModel
        {
            Id = item.Id,
            Note = item.Note ?? "Transfer antar rekening",
            FromWalletName = item.FromWallet.Name,
            ToWalletName = item.ToWallet.Name,
            Amount = item.Amount,
            TransferDate = item.TransferDate
        }).ToList();

        model.UnreadNotificationCount = await _db.Notifications.AsNoTracking()
            .CountAsync(item => item.ReadAtUtc == null, cancellationToken);

        return model;
    }

    private static (string Label, string Detail, string Icon, string CardClass) GetWalletTypeMeta(WalletType type)
        => type switch
        {
            WalletType.BankAccount => ("BANK", "Rekening bank", "bi-bank", "wallet-card--bank"),
            WalletType.EWallet => ("E-WALLET", "Dompet digital", "bi-phone", "wallet-card--ewallet"),
            WalletType.Cash => ("TUNAI", "Uang tunai", "bi-cash-stack", "wallet-card--cash"),
            _ => ("LAINNYA", "Rekening lainnya", "bi-wallet2", "wallet-card--other")
        };

    private static string? NormalizeOptional(string? value)
        => string.IsNullOrWhiteSpace(value) ? null : value.Trim();
}
