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
public sealed class TransactionsController : Controller
{
    private readonly FinTrackDbContext _db;
    private readonly UserManager<ApplicationUser> _userManager;
    private readonly IWalletBalanceService _walletBalances;
    private readonly ILogger<TransactionsController> _logger;

    public TransactionsController(
        FinTrackDbContext db,
        UserManager<ApplicationUser> userManager,
        IWalletBalanceService walletBalances,
        ILogger<TransactionsController> logger)
    {
        _db = db;
        _userManager = userManager;
        _walletBalances = walletBalances;
        _logger = logger;
    }

    [HttpGet]
    public async Task<IActionResult> Index(
        string? search,
        string? type,
        int? categoryId,
        int? walletId,
        DateOnly? dateFrom,
        DateOnly? dateTo,
        int page = 1,
        int pageSize = 10,
        string? newType = null,
        CancellationToken cancellationToken = default)
    {
        var model = await BuildIndexViewModelAsync(
            search, type, categoryId, walletId, dateFrom, dateTo, page, pageSize, cancellationToken);

        if (string.Equals(newType, "Income", StringComparison.OrdinalIgnoreCase))
        {
            model.TransactionForm.Type = TransactionType.Income;
            model.OpenModal = "transactionModal";
        }
        else if (string.Equals(newType, "Expense", StringComparison.OrdinalIgnoreCase))
        {
            model.TransactionForm.Type = TransactionType.Expense;
            model.OpenModal = "transactionModal";
        }

        return View(model);
    }

    [HttpPost]
    [ValidateAntiForgeryToken]
    public async Task<IActionResult> Save(
        [Bind(Prefix = "TransactionForm")] TransactionFormInput input,
        CancellationToken cancellationToken)
    {
        var userId = _userManager.GetUserId(User);
        if (string.IsNullOrWhiteSpace(userId)) return Challenge();

        input.Name = input.Name?.Trim() ?? string.Empty;
        input.Note = NormalizeOptional(input.Note);

        if (!Enum.IsDefined(input.Type))
            ModelState.AddModelError("TransactionForm.Type", "Jenis transaksi tidak valid.");

        var today = DateOnly.FromDateTime(DateTime.Today);
        if (input.TransactionDate == default)
            ModelState.AddModelError("TransactionForm.TransactionDate", "Tanggal transaksi wajib diisi.");
        else if (input.TransactionDate > today)
            ModelState.AddModelError("TransactionForm.TransactionDate", "Tanggal transaksi tidak boleh di masa depan.");

        Wallet? wallet = null;
        if (input.WalletId > 0)
        {
            wallet = await _db.Wallets.SingleOrDefaultAsync(
                item => item.Id == input.WalletId && !item.IsArchived,
                cancellationToken);
            if (wallet is null)
                ModelState.AddModelError("TransactionForm.WalletId", "Rekening tidak ditemukan atau sudah diarsipkan.");
        }

        Category? category = null;
        if (input.CategoryId > 0)
        {
            category = await _db.Categories.SingleOrDefaultAsync(
                item => item.Id == input.CategoryId,
                cancellationToken);
            if (category is null)
                ModelState.AddModelError("TransactionForm.CategoryId", "Kategori tidak ditemukan.");
            else if (category.Type == CategoryType.Bill ||
                     (input.Type == TransactionType.Income && category.Type != CategoryType.Income) ||
                     (input.Type == TransactionType.Expense && category.Type != CategoryType.Expense))
                ModelState.AddModelError("TransactionForm.CategoryId", "Kategori tidak sesuai dengan jenis transaksi.");
        }

        if (!ModelState.IsValid)
            return await ReturnIndexWithTransactionModalAsync(input, cancellationToken);

        var isNew = !input.Id.HasValue;
        await using var dbTransaction = input.Type == TransactionType.Expense || !isNew
            ? await _db.Database.BeginTransactionAsync(IsolationLevel.Serializable, cancellationToken)
            : null;

        FinancialTransaction entity;
        if (isNew)
        {
            entity = new FinancialTransaction
            {
                UserId = userId,
                CreatedAtUtc = DateTime.UtcNow
            };
            _db.Transactions.Add(entity);
        }
        else
        {
            var existingId = input.Id.GetValueOrDefault();
            var existingTransaction = await _db.Transactions
                .Include(item => item.Wallet)
                .SingleOrDefaultAsync(item => item.Id == existingId, cancellationToken);
            if (existingTransaction is null)
            {
                if (dbTransaction is not null) await dbTransaction.RollbackAsync(cancellationToken);
                return NotFound();
            }
            entity = existingTransaction;

            if (entity.BillReminderId.HasValue)
            {
                if (dbTransaction is not null) await dbTransaction.RollbackAsync(cancellationToken);
                TempData["TransactionError"] = "Transaksi yang terhubung dengan pembayaran tagihan harus dikelola dari menu Tagihan & Pengingat.";
                return RedirectToAction(nameof(Index));
            }
        }

        var newEffect = input.Type == TransactionType.Income ? input.Amount : -input.Amount;
        if (isNew)
        {
            if (newEffect < 0m)
            {
                var check = await _walletBalances.ValidateBalanceChangeAsync(wallet!, newEffect, cancellationToken);
                if (!check.IsValid)
                {
                    if (dbTransaction is not null) await dbTransaction.RollbackAsync(cancellationToken);
                    ModelState.AddModelError("TransactionForm.Amount",
                        $"Saldo {wallet!.Name} tidak mencukupi. Saldo tersedia {Math.Max(0m, check.CurrentBalance):N0}.");
                    return await ReturnIndexWithTransactionModalAsync(input, cancellationToken);
                }
            }
        }
        else
        {
            var oldEffect = entity.Type == TransactionType.Income ? entity.Amount : -entity.Amount;
            if (entity.WalletId == wallet!.Id)
            {
                var delta = newEffect - oldEffect;
                if (delta < 0m)
                {
                    var check = await _walletBalances.ValidateBalanceChangeAsync(wallet, delta, cancellationToken);
                    if (!check.IsValid)
                    {
                        if (dbTransaction is not null) await dbTransaction.RollbackAsync(cancellationToken);
                        ModelState.AddModelError("TransactionForm.Amount",
                            $"Perubahan ini akan membuat saldo {wallet.Name} menjadi negatif (proyeksi saldo {check.ProjectedBalance:N0}).");
                        return await ReturnIndexWithTransactionModalAsync(input, cancellationToken);
                    }
                }
            }
            else
            {
                var oldWalletDelta = -oldEffect;
                if (oldWalletDelta < 0m)
                {
                    var oldWalletCheck = await _walletBalances.ValidateBalanceChangeAsync(entity.Wallet, oldWalletDelta, cancellationToken);
                    if (!oldWalletCheck.IsValid)
                    {
                        if (dbTransaction is not null) await dbTransaction.RollbackAsync(cancellationToken);
                        ModelState.AddModelError("TransactionForm.WalletId",
                            $"Memindahkan pemasukan dari {entity.Wallet.Name} akan membuat saldonya negatif (proyeksi saldo {oldWalletCheck.ProjectedBalance:N0}).");
                        return await ReturnIndexWithTransactionModalAsync(input, cancellationToken);
                    }
                }

                if (newEffect < 0m)
                {
                    var newWalletCheck = await _walletBalances.ValidateBalanceChangeAsync(wallet, newEffect, cancellationToken);
                    if (!newWalletCheck.IsValid)
                    {
                        if (dbTransaction is not null) await dbTransaction.RollbackAsync(cancellationToken);
                        ModelState.AddModelError("TransactionForm.Amount",
                            $"Saldo {wallet.Name} tidak mencukupi. Saldo tersedia {Math.Max(0m, newWalletCheck.CurrentBalance):N0}.");
                        return await ReturnIndexWithTransactionModalAsync(input, cancellationToken);
                    }
                }
            }
        }

        entity.Type = input.Type;
        entity.WalletId = wallet!.Id;
        entity.CategoryId = category!.Id;
        entity.Name = input.Name;
        entity.Note = input.Note;
        entity.Amount = input.Amount;
        entity.TransactionDate = input.TransactionDate;

        try
        {
            await _db.SaveChangesAsync(cancellationToken);
            if (dbTransaction is not null) await dbTransaction.CommitAsync(cancellationToken);
            TempData["TransactionSuccess"] = isNew
                ? $"Transaksi {entity.Name} berhasil ditambahkan."
                : $"Transaksi {entity.Name} berhasil diperbarui. Saldo rekening dihitung ulang otomatis.";
        }
        catch (DbUpdateException exception)
        {
            if (dbTransaction is not null) await dbTransaction.RollbackAsync(cancellationToken);
            _logger.LogWarning(exception, "Gagal menyimpan transaksi untuk pengguna {UserId}.", userId);
            ModelState.AddModelError(string.Empty, "Transaksi belum berhasil disimpan. Periksa rekening, kategori, dan nominal, lalu coba kembali.");
            return await ReturnIndexWithTransactionModalAsync(input, cancellationToken);
        }

        return RedirectToAction(nameof(Index));
    }

    [HttpPost]
    [ValidateAntiForgeryToken]
    public async Task<IActionResult> Delete(int id, CancellationToken cancellationToken)
    {
        await using var dbTransaction = await _db.Database.BeginTransactionAsync(IsolationLevel.Serializable, cancellationToken);
        var transaction = await _db.Transactions
            .Include(item => item.Wallet)
            .SingleOrDefaultAsync(item => item.Id == id, cancellationToken);
        if (transaction is null)
        {
            await dbTransaction.RollbackAsync(cancellationToken);
            return NotFound();
        }

        if (transaction.BillReminderId.HasValue)
        {
            await dbTransaction.RollbackAsync(cancellationToken);
            TempData["TransactionError"] = "Transaksi pembayaran tagihan tidak dapat dihapus dari sini. Kelola pembayaran melalui menu Tagihan & Pengingat.";
            return RedirectToAction(nameof(Index));
        }

        if (transaction.Type == TransactionType.Income)
        {
            var check = await _walletBalances.ValidateBalanceChangeAsync(transaction.Wallet, -transaction.Amount, cancellationToken);
            if (!check.IsValid)
            {
                await dbTransaction.RollbackAsync(cancellationToken);
                TempData["TransactionError"] =
                    $"Transaksi pemasukan {transaction.Name} tidak dapat dihapus karena akan membuat saldo {transaction.Wallet.Name} negatif (proyeksi saldo {check.ProjectedBalance:N0}).";
                return RedirectToAction(nameof(Index));
            }
        }

        _db.Transactions.Remove(transaction);
        await _db.SaveChangesAsync(cancellationToken);
        await dbTransaction.CommitAsync(cancellationToken);
        TempData["TransactionSuccess"] = "Transaksi berhasil dihapus. Saldo rekening dan ringkasan dashboard telah dihitung ulang.";
        return RedirectToAction(nameof(Index));
    }

    [HttpPost]
    [ValidateAntiForgeryToken]
    public async Task<IActionResult> SaveCategory(
        [Bind(Prefix = "CategoryForm")] CategoryFormInput input,
        CancellationToken cancellationToken)
    {
        var userId = _userManager.GetUserId(User);
        if (string.IsNullOrWhiteSpace(userId)) return Challenge();

        input.Name = input.Name?.Trim() ?? string.Empty;
        input.Icon = NormalizeOptional(input.Icon);
        input.Color = NormalizeOptional(input.Color);

        if (!Enum.IsDefined(input.Type))
            ModelState.AddModelError("CategoryForm.Type", "Jenis kategori tidak valid.");

        if (ModelState.IsValid)
        {
            var duplicateName = await _db.Categories.AnyAsync(
                item => item.Id != (input.Id ?? 0) && item.Type == input.Type && item.Name == input.Name,
                cancellationToken);
            if (duplicateName)
                ModelState.AddModelError("CategoryForm.Name", "Nama kategori dengan jenis tersebut sudah digunakan.");
        }

        Category? existing = null;
        if (input.Id.HasValue)
        {
            existing = await _db.Categories.SingleOrDefaultAsync(
                item => item.Id == input.Id.Value,
                cancellationToken);
            if (existing is null) return NotFound();

            if (existing.Type != input.Type)
            {
                var hasTransactions = await _db.Transactions.AnyAsync(item => item.CategoryId == existing.Id, cancellationToken);
                var hasBudgets = await _db.Budgets.AnyAsync(item => item.CategoryId == existing.Id, cancellationToken);
                var hasRecurring = await _db.RecurringTransactionTemplates.AnyAsync(item => item.CategoryId == existing.Id, cancellationToken);
                if (hasTransactions || hasBudgets || hasRecurring)
                    ModelState.AddModelError("CategoryForm.Type", "Jenis kategori tidak dapat diubah karena kategori sudah digunakan. Buat kategori baru dengan jenis yang diinginkan.");
            }
        }

        if (!ModelState.IsValid)
            return await ReturnIndexWithCategoryModalAsync(input, cancellationToken);

        if (existing is null)
        {
            existing = new Category
            {
                UserId = userId,
                CreatedAtUtc = DateTime.UtcNow
            };
            _db.Categories.Add(existing);
        }

        existing.Name = input.Name;
        existing.Type = input.Type;
        existing.Icon = input.Icon;
        existing.Color = input.Color;

        try
        {
            await _db.SaveChangesAsync(cancellationToken);
            TempData["TransactionSuccess"] = input.Id.HasValue
                ? $"Kategori {existing.Name} berhasil diperbarui."
                : $"Kategori {existing.Name} berhasil ditambahkan.";
        }
        catch (DbUpdateException exception)
        {
            _logger.LogWarning(exception, "Gagal menyimpan kategori untuk pengguna {UserId}.", userId);
            ModelState.AddModelError(string.Empty, "Kategori belum berhasil disimpan. Pastikan nama kategori tidak duplikat.");
            return await ReturnIndexWithCategoryModalAsync(input, cancellationToken);
        }

        return RedirectToAction(nameof(Index));
    }

    [HttpPost]
    [ValidateAntiForgeryToken]
    public async Task<IActionResult> DeleteCategory(int id, CancellationToken cancellationToken)
    {
        var category = await _db.Categories.SingleOrDefaultAsync(item => item.Id == id, cancellationToken);
        if (category is null) return NotFound();

        if (category.IsDefault)
        {
            TempData["TransactionError"] = "Kategori bawaan tidak dapat dihapus. Lu masih bisa mengubah nama, ikon, dan warnanya.";
            return RedirectToAction(nameof(Index));
        }

        var hasTransactions = await _db.Transactions.AnyAsync(item => item.CategoryId == id, cancellationToken);
        var hasBudgets = await _db.Budgets.AnyAsync(item => item.CategoryId == id, cancellationToken);
        var hasRecurring = await _db.RecurringTransactionTemplates.AnyAsync(item => item.CategoryId == id, cancellationToken);
        if (hasTransactions || hasBudgets || hasRecurring)
        {
            TempData["TransactionError"] = "Kategori masih digunakan oleh transaksi, anggaran, atau transaksi berulang. Ubah atau hapus data terkait terlebih dahulu.";
            return RedirectToAction(nameof(Index));
        }

        _db.Categories.Remove(category);
        await _db.SaveChangesAsync(cancellationToken);
        TempData["TransactionSuccess"] = $"Kategori {category.Name} berhasil dihapus.";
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
            TempData["TransactionError"] = "Preferensi tema belum berhasil disimpan.";
        }

        return RedirectToAction(nameof(Index));
    }

    private async Task<IActionResult> ReturnIndexWithTransactionModalAsync(
        TransactionFormInput input,
        CancellationToken cancellationToken)
    {
        var model = await BuildIndexViewModelAsync(null, null, null, null, null, null, 1, 10, cancellationToken);
        model.TransactionForm = input;
        model.OpenModal = "transactionModal";
        return View("Index", model);
    }

    private async Task<IActionResult> ReturnIndexWithCategoryModalAsync(
        CategoryFormInput input,
        CancellationToken cancellationToken)
    {
        var model = await BuildIndexViewModelAsync(null, null, null, null, null, null, 1, 10, cancellationToken);
        model.CategoryForm = input;
        model.OpenModal = "categoryModal";
        return View("Index", model);
    }

    private async Task<TransactionsIndexViewModel> BuildIndexViewModelAsync(
        string? search,
        string? type,
        int? categoryId,
        int? walletId,
        DateOnly? dateFrom,
        DateOnly? dateTo,
        int page,
        int pageSize,
        CancellationToken cancellationToken)
    {
        var user = await _userManager.GetUserAsync(User);
        if (user is null) throw new InvalidOperationException("Pengguna yang sedang login tidak ditemukan.");

        var model = new TransactionsIndexViewModel
        {
            DisplayName = UserDisplayHelper.GetDisplayName(user),
            Email = user.Email ?? string.Empty,
            AvatarUrl = UserDisplayHelper.GetSafeAvatarUrl(user.AvatarPath),
            PreferredTheme = UserDisplayHelper.NormalizeTheme(user.PreferredTheme),
            CurrencyFormat = UserDisplayHelper.NormalizeCurrencyFormat(user.CurrencyFormat),
            Search = string.IsNullOrWhiteSpace(search) ? null : search.Trim(),
            TypeFilter = type,
            CategoryFilter = categoryId,
            WalletFilter = walletId,
            DateFrom = dateFrom,
            DateTo = dateTo,
            Page = Math.Max(page, 1),
            PageSize = pageSize is 10 or 20 or 50 ? pageSize : 10,
            DatabaseConnected = await _db.Database.CanConnectAsync(cancellationToken)
        };

        if (!model.DatabaseConnected) return model;

        await EnsureDefaultCategoriesAsync(user.Id, cancellationToken);

        model.Categories = await _db.Categories.AsNoTracking()
            .OrderBy(item => item.Type)
            .ThenBy(item => item.Name)
            .Select(item => new CategoryOptionViewModel
            {
                Id = item.Id,
                Name = item.Name,
                Type = item.Type,
                Icon = item.Icon,
                Color = item.Color,
                IsDefault = item.IsDefault
            })
            .ToListAsync(cancellationToken);

        model.TransactionCategories = model.Categories
            .Where(item => item.Type is CategoryType.Income or CategoryType.Expense)
            .ToList();

        model.Wallets = await _db.Wallets.AsNoTracking()
            .Where(item => !item.IsArchived)
            .OrderBy(item => item.Name)
            .Select(item => new WalletOptionViewModel
            {
                Id = item.Id,
                Name = item.Name,
                IsArchived = item.IsArchived
            })
            .ToListAsync(cancellationToken);

        var countsByCategory = await _db.Transactions.AsNoTracking()
            .GroupBy(item => item.CategoryId)
            .Select(group => new { CategoryId = group.Key, Count = group.Count() })
            .ToDictionaryAsync(item => item.CategoryId, item => item.Count, cancellationToken);
        var budgetsByCategory = await _db.Budgets.AsNoTracking()
            .GroupBy(item => item.CategoryId)
            .Select(group => new { CategoryId = group.Key, Count = group.Count() })
            .ToDictionaryAsync(item => item.CategoryId, item => item.Count, cancellationToken);
        var recurringByCategory = await _db.RecurringTransactionTemplates.AsNoTracking()
            .GroupBy(item => item.CategoryId)
            .Select(group => new { CategoryId = group.Key, Count = group.Count() })
            .ToDictionaryAsync(item => item.CategoryId, item => item.Count, cancellationToken);

        model.CategoryRows = model.Categories.Select(item => new CategoryRowViewModel
        {
            Id = item.Id,
            Name = item.Name,
            Type = item.Type,
            Icon = item.Icon,
            Color = item.Color,
            IsDefault = item.IsDefault,
            TransactionCount = GetCount(countsByCategory, item.Id),
            BudgetCount = GetCount(budgetsByCategory, item.Id),
            RecurringCount = GetCount(recurringByCategory, item.Id)
        }).ToList();

        if (model.DateFrom.HasValue && model.DateTo.HasValue && model.DateFrom.Value > model.DateTo.Value)
            (model.DateFrom, model.DateTo) = (model.DateTo, model.DateFrom);

        var query = _db.Transactions.AsNoTracking()
            .Include(item => item.Category)
            .Include(item => item.Wallet)
            .AsQueryable();

        if (!string.IsNullOrWhiteSpace(model.Search))
        {
            var term = model.Search;
            query = query.Where(item => item.Name.Contains(term) ||
                                        (item.Note != null && item.Note.Contains(term)) ||
                                        item.Category.Name.Contains(term) ||
                                        item.Wallet.Name.Contains(term));
        }

        if (Enum.TryParse<TransactionType>(model.TypeFilter, true, out var parsedType) && Enum.IsDefined(parsedType))
            query = query.Where(item => item.Type == parsedType);
        else
            model.TypeFilter = null;

        if (model.CategoryFilter.HasValue)
            query = query.Where(item => item.CategoryId == model.CategoryFilter.Value);
        if (model.WalletFilter.HasValue)
            query = query.Where(item => item.WalletId == model.WalletFilter.Value);
        if (model.DateFrom.HasValue)
            query = query.Where(item => item.TransactionDate >= model.DateFrom.Value);
        if (model.DateTo.HasValue)
            query = query.Where(item => item.TransactionDate <= model.DateTo.Value);
        model.TotalCount = await query.CountAsync(cancellationToken);
        model.FilteredIncome = await query.Where(item => item.Type == TransactionType.Income)
            .Select(item => (decimal?)item.Amount).SumAsync(cancellationToken) ?? 0m;
        model.FilteredExpense = await query.Where(item => item.Type == TransactionType.Expense)
            .Select(item => (decimal?)item.Amount).SumAsync(cancellationToken) ?? 0m;

        model.TotalPages = Math.Max(1, (int)Math.Ceiling(model.TotalCount / (double)model.PageSize));
        model.Page = Math.Min(model.Page, model.TotalPages);

        var rows = await query
            .OrderByDescending(item => item.TransactionDate)
            .ThenByDescending(item => item.CreatedAtUtc)
            .Skip((model.Page - 1) * model.PageSize)
            .Take(model.PageSize)
            .ToListAsync(cancellationToken);

        model.Transactions = rows.Select(item => new TransactionRowViewModel
        {
            Id = item.Id,
            Name = item.Name,
            Note = item.Note,
            CategoryName = item.Category.Name,
            CategoryIcon = item.Category.Icon,
            CategoryColor = item.Category.Color,
            WalletName = item.Wallet.Name,
            WalletId = item.WalletId,
            CategoryId = item.CategoryId,
            Type = item.Type,
            Amount = item.Amount,
            TransactionDate = item.TransactionDate,
            IsLinkedToBill = item.BillReminderId.HasValue
        }).ToList();

        model.UnreadNotificationCount = await _db.Notifications.AsNoTracking()
            .CountAsync(item => item.ReadAtUtc == null, cancellationToken);

        return model;
    }

    private async Task EnsureDefaultCategoriesAsync(string userId, CancellationToken cancellationToken)
    {
        if (await _db.Categories.AnyAsync(cancellationToken)) return;

        var defaults = new[]
        {
            new Category { UserId = userId, Name = "Gaji", Type = CategoryType.Income, Icon = "bi-wallet2", Color = "#16A34A", IsDefault = true },
            new Category { UserId = userId, Name = "Bonus", Type = CategoryType.Income, Icon = "bi-gift", Color = "#22A06B", IsDefault = true },
            new Category { UserId = userId, Name = "Freelance", Type = CategoryType.Income, Icon = "bi-laptop", Color = "#0D9488", IsDefault = true },
            new Category { UserId = userId, Name = "Hadiah", Type = CategoryType.Income, Icon = "bi-balloon", Color = "#14B8A6", IsDefault = true },
            new Category { UserId = userId, Name = "Investasi", Type = CategoryType.Income, Icon = "bi-graph-up-arrow", Color = "#059669", IsDefault = true },
            new Category { UserId = userId, Name = "Makanan", Type = CategoryType.Expense, Icon = "bi-egg-fried", Color = "#F97316", IsDefault = true },
            new Category { UserId = userId, Name = "Transportasi", Type = CategoryType.Expense, Icon = "bi-car-front", Color = "#3B82F6", IsDefault = true },
            new Category { UserId = userId, Name = "Belanja", Type = CategoryType.Expense, Icon = "bi-bag", Color = "#A855F7", IsDefault = true },
            new Category { UserId = userId, Name = "Tagihan", Type = CategoryType.Expense, Icon = "bi-receipt", Color = "#64748B", IsDefault = true },
            new Category { UserId = userId, Name = "Kesehatan", Type = CategoryType.Expense, Icon = "bi-heart-pulse", Color = "#EF4444", IsDefault = true },
            new Category { UserId = userId, Name = "Pendidikan", Type = CategoryType.Expense, Icon = "bi-book", Color = "#0EA5E9", IsDefault = true },
            new Category { UserId = userId, Name = "Hiburan", Type = CategoryType.Expense, Icon = "bi-controller", Color = "#8B5CF6", IsDefault = true },
            new Category { UserId = userId, Name = "Lainnya", Type = CategoryType.Expense, Icon = "bi-three-dots", Color = "#64748B", IsDefault = true },
            new Category { UserId = userId, Name = "Listrik", Type = CategoryType.Bill, Icon = "bi-lightning-charge", Color = "#EAB308", IsDefault = true },
            new Category { UserId = userId, Name = "Air", Type = CategoryType.Bill, Icon = "bi-droplet", Color = "#0EA5E9", IsDefault = true },
            new Category { UserId = userId, Name = "Internet", Type = CategoryType.Bill, Icon = "bi-wifi", Color = "#6366F1", IsDefault = true },
            new Category { UserId = userId, Name = "Cicilan", Type = CategoryType.Bill, Icon = "bi-calendar-check", Color = "#D97706", IsDefault = true }
        };

        _db.Categories.AddRange(defaults);
        await _db.SaveChangesAsync(cancellationToken);
    }

    private static string? NormalizeOptional(string? value)
        => string.IsNullOrWhiteSpace(value) ? null : value.Trim();

    private static int GetCount(IReadOnlyDictionary<int, int> values, int id)
        => values.TryGetValue(id, out var value) ? value : 0;
}
