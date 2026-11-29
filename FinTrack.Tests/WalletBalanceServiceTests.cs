using FinTrack.Web.Data;
using FinTrack.Web.Models;
using FinTrack.Web.Services;
using Microsoft.EntityFrameworkCore;
using Xunit;

namespace FinTrack.Tests;

public sealed class WalletBalanceServiceTests
{
    private static FinTrackDbContext CreateContext(TestCurrentUserService currentUser, string dbName)
    {
        var options = new DbContextOptionsBuilder<FinTrackDbContext>()
            .UseInMemoryDatabase(dbName)
            .Options;
        return new FinTrackDbContext(options, currentUser);
    }

    [Fact]
    public async Task BalanceCalculation_IncludesIncomeExpenseTransfersAndGoalContributions()
    {
        var currentUser = new TestCurrentUserService { UserId = "user-1" };
        await using var db = CreateContext(currentUser, Guid.NewGuid().ToString("N"));

        var mainWallet = new Wallet { UserId = "user-1", Name = "BCA", Type = WalletType.BankAccount, InitialBalance = 1_000_000m };
        var cashWallet = new Wallet { UserId = "user-1", Name = "Tunai", Type = WalletType.Cash, InitialBalance = 200_000m };
        var catIncome = new Category { UserId = "user-1", Name = "Gaji", Type = CategoryType.Income };
        var catExpense = new Category { UserId = "user-1", Name = "Makanan", Type = CategoryType.Expense };
        var goal = new SavingsGoal { UserId = "user-1", Name = "Dana Darurat", TargetAmount = 5_000_000m };

        db.Wallets.AddRange(mainWallet, cashWallet);
        db.Categories.AddRange(catIncome, catExpense);
        db.SavingsGoals.Add(goal);
        await db.SaveChangesAsync();

        db.Transactions.AddRange(
            new FinancialTransaction
            {
                UserId = "user-1", WalletId = mainWallet.Id, CategoryId = catIncome.Id,
                Type = TransactionType.Income, Name = "Gaji", Amount = 500_000m, TransactionDate = new DateOnly(2026, 11, 1)
            },
            new FinancialTransaction
            {
                UserId = "user-1", WalletId = mainWallet.Id, CategoryId = catExpense.Id,
                Type = TransactionType.Expense, Name = "Makan", Amount = 150_000m, TransactionDate = new DateOnly(2026, 11, 2)
            });

        db.Transfers.Add(new WalletTransfer
        {
            UserId = "user-1", FromWalletId = mainWallet.Id, ToWalletId = cashWallet.Id,
            Amount = 100_000m, TransferDate = new DateOnly(2026, 11, 3)
        });

        db.GoalContributions.Add(new GoalContribution
        {
            UserId = "user-1", SavingsGoalId = goal.Id, WalletId = mainWallet.Id,
            Amount = 250_000m, ContributionDate = new DateOnly(2026, 11, 4)
        });

        await db.SaveChangesAsync();

        var service = new WalletBalanceService(db);
        var singleMain = await service.CalculateBalanceAsync(mainWallet);
        var singleCash = await service.CalculateBalanceAsync(cashWallet);
        var batch = await service.GetBalancesAsync(new[] { mainWallet, cashWallet });

        // BCA: 1,000,000 + 500,000 - 150,000 - 100,000 (transfer out) - 250,000 (goal) = 1,000,000
        Assert.Equal(1_000_000m, singleMain);
        Assert.Equal(1_000_000m, batch[mainWallet.Id]);

        // Tunai: 200,000 + 100,000 (transfer in) = 300,000
        Assert.Equal(300_000m, singleCash);
        Assert.Equal(300_000m, batch[cashWallet.Id]);
    }

    [Fact]
    public async Task GlobalQueryFilter_IsolatesDataBetweenUsers()
    {
        var dbName = Guid.NewGuid().ToString("N");
        var currentUser = new TestCurrentUserService { UserId = "user-a" };

        await using (var dbA = CreateContext(currentUser, dbName))
        {
            var walletA = new Wallet { UserId = "user-a", Name = "Dompet A", Type = WalletType.Cash, InitialBalance = 500_000m };
            dbA.Wallets.Add(walletA);
            await dbA.SaveChangesAsync();
        }

        currentUser.UserId = "user-b";
        await using (var dbB = CreateContext(currentUser, dbName))
        {
            var walletsVisibleToB = await dbB.Wallets.ToListAsync();
            Assert.Empty(walletsVisibleToB);

            var walletB = new Wallet { UserId = "user-b", Name = "Dompet B", Type = WalletType.Cash, InitialBalance = 750_000m };
            dbB.Wallets.Add(walletB);
            await dbB.SaveChangesAsync();

            var service = new WalletBalanceService(dbB);
            var balances = await service.GetBalancesAsync(new[] { walletB });
            Assert.Single(balances);
            Assert.Equal(750_000m, balances[walletB.Id]);
        }
    }

    [Fact]
    public async Task GetHistoryCountsAsync_AggregatesAllRelatedEntities()
    {
        var currentUser = new TestCurrentUserService { UserId = "user-1" };
        await using var db = CreateContext(currentUser, Guid.NewGuid().ToString("N"));

        var wallet = new Wallet { UserId = "user-1", Name = "Mandiri", Type = WalletType.BankAccount, InitialBalance = 1_000_000m };
        var category = new Category { UserId = "user-1", Name = "Tagihan", Type = CategoryType.Expense };
        var goal = new SavingsGoal { UserId = "user-1", Name = "Laptop", TargetAmount = 10_000_000m };
        db.Wallets.Add(wallet);
        db.Categories.Add(category);
        db.SavingsGoals.Add(goal);
        await db.SaveChangesAsync();

        db.Transactions.Add(new FinancialTransaction
        {
            UserId = "user-1", WalletId = wallet.Id, CategoryId = category.Id,
            Type = TransactionType.Expense, Name = "Listrik", Amount = 100_000m, TransactionDate = new DateOnly(2026, 11, 1)
        });
        db.BillReminders.Add(new BillReminder
        {
            UserId = "user-1", WalletId = wallet.Id, Name = "Internet", Amount = 300_000m, DueDate = new DateOnly(2026, 11, 20)
        });
        db.GoalContributions.Add(new GoalContribution
        {
            UserId = "user-1", WalletId = wallet.Id, SavingsGoalId = goal.Id, Amount = 200_000m, ContributionDate = new DateOnly(2026, 11, 5)
        });
        await db.SaveChangesAsync();

        var service = new WalletBalanceService(db);
        var counts = await service.GetHistoryCountsAsync();

        Assert.True(counts.TryGetValue(wallet.Id, out var walletCounts));
        Assert.Equal(1, walletCounts!.Transactions);
        Assert.Equal(0, walletCounts.Transfers);
        Assert.Equal(1, walletCounts.Bills);
        Assert.Equal(1, walletCounts.GoalContributions);
        Assert.True(walletCounts.HasAny);
    }

    [Fact]
    public async Task ValidateBalanceChangeAsync_RejectsChangesThatResultInNegativeBalance()
    {
        var currentUser = new TestCurrentUserService { UserId = "user-1" };
        await using var db = CreateContext(currentUser, Guid.NewGuid().ToString("N"));

        var wallet = new Wallet { UserId = "user-1", Name = "BCA", Type = WalletType.BankAccount, InitialBalance = 0m };
        var catIncome = new Category { UserId = "user-1", Name = "Gaji", Type = CategoryType.Income };
        var catExpense = new Category { UserId = "user-1", Name = "Makan", Type = CategoryType.Expense };
        db.Wallets.Add(wallet);
        db.Categories.AddRange(catIncome, catExpense);
        await db.SaveChangesAsync();

        db.Transactions.AddRange(
            new FinancialTransaction
            {
                UserId = "user-1", WalletId = wallet.Id, CategoryId = catIncome.Id,
                Type = TransactionType.Income, Name = "Gaji", Amount = 1_000_000m, TransactionDate = new DateOnly(2026, 11, 1)
            },
            new FinancialTransaction
            {
                UserId = "user-1", WalletId = wallet.Id, CategoryId = catExpense.Id,
                Type = TransactionType.Expense, Name = "Makan", Amount = 900_000m, TransactionDate = new DateOnly(2026, 11, 2)
            });
        await db.SaveChangesAsync();

        var service = new WalletBalanceService(db);
        var invalid = await service.ValidateBalanceChangeAsync(wallet, -1_000_000m);
        var valid = await service.ValidateBalanceChangeAsync(wallet, -100_000m);

        Assert.False(invalid.IsValid);
        Assert.Equal(100_000m, invalid.CurrentBalance);
        Assert.Equal(-900_000m, invalid.ProjectedBalance);

        Assert.True(valid.IsValid);
        Assert.Equal(0m, valid.ProjectedBalance);
    }
}
