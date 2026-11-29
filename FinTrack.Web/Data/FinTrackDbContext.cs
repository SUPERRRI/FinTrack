using FinTrack.Web.Models;
using FinTrack.Web.Services;
using Microsoft.AspNetCore.Identity.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace FinTrack.Web.Data;

public sealed class FinTrackDbContext : IdentityDbContext<ApplicationUser>
{
    private readonly ICurrentUserService _currentUser;

    public FinTrackDbContext(
        DbContextOptions<FinTrackDbContext> options,
        ICurrentUserService currentUser) : base(options)
    {
        _currentUser = currentUser;
    }

    // EF Core reads this context property when applying the global user filters.
    public string CurrentUserId => _currentUser.UserId ?? string.Empty;

    public DbSet<Wallet> Wallets => Set<Wallet>();
    public DbSet<Category> Categories => Set<Category>();
    public DbSet<FinancialTransaction> Transactions => Set<FinancialTransaction>();
    public DbSet<WalletTransfer> Transfers => Set<WalletTransfer>();
    public DbSet<Budget> Budgets => Set<Budget>();
    public DbSet<SavingsGoal> SavingsGoals => Set<SavingsGoal>();
    public DbSet<GoalContribution> GoalContributions => Set<GoalContribution>();
    public DbSet<BillReminder> BillReminders => Set<BillReminder>();
    public DbSet<RecurringTransactionTemplate> RecurringTransactionTemplates => Set<RecurringTransactionTemplate>();
    public DbSet<AppNotification> Notifications => Set<AppNotification>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);

        ConfigureOwnedEntity(modelBuilder.Entity<Wallet>(), "Wallets");
        ConfigureOwnedEntity(modelBuilder.Entity<Category>(), "Categories");
        ConfigureOwnedEntity(modelBuilder.Entity<FinancialTransaction>(), "Transactions");
        ConfigureOwnedEntity(modelBuilder.Entity<WalletTransfer>(), "Transfers");
        ConfigureOwnedEntity(modelBuilder.Entity<Budget>(), "Budgets");
        ConfigureOwnedEntity(modelBuilder.Entity<SavingsGoal>(), "SavingsGoals");
        ConfigureOwnedEntity(modelBuilder.Entity<GoalContribution>(), "GoalContributions");
        ConfigureOwnedEntity(modelBuilder.Entity<BillReminder>(), "BillReminders");
        ConfigureOwnedEntity(modelBuilder.Entity<RecurringTransactionTemplate>(), "RecurringTransactionTemplates");
        ConfigureOwnedEntity(modelBuilder.Entity<AppNotification>(), "Notifications");

        modelBuilder.Entity<Wallet>(entity =>
        {
            entity.Property(x => x.InitialBalance).HasPrecision(18, 2);
            entity.Property(x => x.Type).HasConversion<string>().HasMaxLength(24);
            entity.HasIndex(x => new { x.UserId, x.Name }).IsUnique();
        });

        modelBuilder.Entity<Category>(entity =>
        {
            entity.Property(x => x.Type).HasConversion<string>().HasMaxLength(24);
            entity.HasIndex(x => new { x.UserId, x.Type, x.Name }).IsUnique();
        });

        modelBuilder.Entity<FinancialTransaction>(entity =>
        {
            entity.Property(x => x.Type).HasConversion<string>().HasMaxLength(16);
            entity.Property(x => x.Amount).HasPrecision(18, 2);
            entity.Property(x => x.TransactionDate).HasColumnType("date");
            entity.HasIndex(x => new { x.UserId, x.TransactionDate });
            entity.HasIndex(x => new { x.UserId, x.CategoryId, x.TransactionDate });
            entity.HasOne(x => x.Wallet).WithMany(x => x.Transactions)
                .HasForeignKey(x => new { x.WalletId, x.UserId })
                .HasPrincipalKey(x => new { x.Id, x.UserId })
                .OnDelete(DeleteBehavior.Restrict);
            entity.HasOne(x => x.Category).WithMany(x => x.Transactions)
                .HasForeignKey(x => new { x.CategoryId, x.UserId })
                .HasPrincipalKey(x => new { x.Id, x.UserId })
                .OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<WalletTransfer>(entity =>
        {
            entity.Property(x => x.Amount).HasPrecision(18, 2);
            entity.Property(x => x.TransferDate).HasColumnType("date");
            entity.HasIndex(x => new { x.UserId, x.TransferDate });
            entity.HasOne(x => x.FromWallet).WithMany(x => x.TransfersFrom)
                .HasForeignKey(x => new { x.FromWalletId, x.UserId })
                .HasPrincipalKey(x => new { x.Id, x.UserId })
                .OnDelete(DeleteBehavior.Restrict);
            entity.HasOne(x => x.ToWallet).WithMany(x => x.TransfersTo)
                .HasForeignKey(x => new { x.ToWalletId, x.UserId })
                .HasPrincipalKey(x => new { x.Id, x.UserId })
                .OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<Budget>(entity =>
        {
            entity.Property(x => x.LimitAmount).HasPrecision(18, 2);
            entity.HasIndex(x => new { x.UserId, x.CategoryId, x.Year, x.Month }).IsUnique();
            entity.HasOne(x => x.Category).WithMany(x => x.Budgets)
                .HasForeignKey(x => new { x.CategoryId, x.UserId })
                .HasPrincipalKey(x => new { x.Id, x.UserId })
                .OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<SavingsGoal>(entity =>
        {
            entity.Property(x => x.TargetAmount).HasPrecision(18, 2);
            entity.Property(x => x.TargetDate).HasColumnType("date");
            entity.HasIndex(x => new { x.UserId, x.IsArchived });
        });

        modelBuilder.Entity<GoalContribution>(entity =>
        {
            entity.Property(x => x.Amount).HasPrecision(18, 2);
            entity.Property(x => x.ContributionDate).HasColumnType("date");
            entity.HasOne(x => x.SavingsGoal).WithMany(x => x.Contributions)
                .HasForeignKey(x => new { x.SavingsGoalId, x.UserId })
                .HasPrincipalKey(x => new { x.Id, x.UserId })
                .OnDelete(DeleteBehavior.Restrict);
            entity.HasOne(x => x.Wallet).WithMany()
                .HasForeignKey(x => new { x.WalletId, x.UserId })
                .HasPrincipalKey(x => new { x.Id, x.UserId })
                .OnDelete(DeleteBehavior.Restrict);
            entity.HasIndex(x => new { x.UserId, x.WalletId, x.ContributionDate });
        });

        modelBuilder.Entity<BillReminder>(entity =>
        {
            entity.Property(x => x.Amount).HasPrecision(18, 2);
            entity.Property(x => x.DueDate).HasColumnType("date");
            entity.Property(x => x.Status).HasConversion<string>().HasMaxLength(16);
            entity.Property(x => x.RecurrenceFrequency).HasConversion<string>().HasMaxLength(16);
            entity.Property(x => x.RecurrenceEndDate).HasColumnType("date");
            entity.HasIndex(x => new { x.UserId, x.RecurrenceGroupId, x.DueDate }).IsUnique()
                .HasFilter("\"RecurrenceGroupId\" IS NOT NULL");
            entity.HasIndex(x => new { x.UserId, x.IsArchived, x.DueDate });
            entity.HasIndex(x => new { x.UserId, x.DueDate, x.Status });
            entity.HasOne(x => x.Wallet).WithMany()
                .HasForeignKey(x => new { x.WalletId, x.UserId })
                .HasPrincipalKey(x => new { x.Id, x.UserId })
                .OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<RecurringTransactionTemplate>(entity =>
        {
            entity.Property(x => x.Type).HasConversion<string>().HasMaxLength(16);
            entity.Property(x => x.Frequency).HasConversion<string>().HasMaxLength(16);
            entity.Property(x => x.Amount).HasPrecision(18, 2);
            entity.Property(x => x.StartDate).HasColumnType("date");
            entity.Property(x => x.EndDate).HasColumnType("date");
            entity.Property(x => x.NextRunDate).HasColumnType("date");
            entity.HasOne(x => x.Wallet).WithMany()
                .HasForeignKey(x => new { x.WalletId, x.UserId })
                .HasPrincipalKey(x => new { x.Id, x.UserId })
                .OnDelete(DeleteBehavior.Restrict);
            entity.HasOne(x => x.Category).WithMany()
                .HasForeignKey(x => new { x.CategoryId, x.UserId })
                .HasPrincipalKey(x => new { x.Id, x.UserId })
                .OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<AppNotification>(entity =>
        {
            entity.Property(x => x.Type).HasConversion<string>().HasMaxLength(24);
            entity.HasIndex(x => new { x.UserId, x.CreatedAtUtc });
        });
    }

    private void ConfigureOwnedEntity<TEntity>(EntityTypeBuilder<TEntity> entity, string tableName)
        where TEntity : UserOwnedEntity
    {
        entity.ToTable(tableName);
        entity.HasKey(x => x.Id);
        entity.HasAlternateKey(x => new { x.Id, x.UserId });
        entity.Property(x => x.UserId).HasMaxLength(450).IsRequired();
        entity.HasIndex(x => x.UserId);
        entity.HasOne<ApplicationUser>().WithMany().HasForeignKey(x => x.UserId)
            .OnDelete(DeleteBehavior.Cascade);
        entity.HasQueryFilter(x => x.UserId == CurrentUserId);
    }
}
