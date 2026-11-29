using Microsoft.EntityFrameworkCore;

namespace MyVirtualNook.Api.Data;

public class NookDbContext(DbContextOptions<NookDbContext> options) : DbContext(options)
{
    public DbSet<NookUser> Users => Set<NookUser>();
    public DbSet<UserSession> Sessions => Set<UserSession>();
    public DbSet<MoodEntryEntity> Moods => Set<MoodEntryEntity>();
    public DbSet<PlanItemEntity> Plans => Set<PlanItemEntity>();
    public DbSet<DiaryEntryEntity> DiaryEntries => Set<DiaryEntryEntity>();
    public DbSet<CapsuleEntity> Capsules => Set<CapsuleEntity>();
    public DbSet<PromptEntryEntity> Prompts => Set<PromptEntryEntity>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        // Tell Npgsql to store DateTime as "timestamp without time zone"
        // so we don't need to worry about UTC conversion for local timestamps.
        foreach (var entityType in modelBuilder.Model.GetEntityTypes())
        {
            foreach (var property in entityType.GetProperties())
            {
                if (property.ClrType == typeof(DateTime) || property.ClrType == typeof(DateTime?))
                    property.SetColumnType("timestamp without time zone");
            }
        }

        modelBuilder.Entity<NookUser>(b =>
        {
            b.HasIndex(u => u.Email).IsUnique();
        });

        modelBuilder.Entity<UserSession>(b =>
        {
            b.HasIndex(s => s.TokenHash).IsUnique();
            b.HasOne(s => s.User)
                .WithMany(u => u.Sessions)
                .HasForeignKey(s => s.UserId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<MoodEntryEntity>(b =>
        {
            b.HasIndex(m => new { m.UserId, m.At });
            b.HasOne(m => m.User)
                .WithMany(u => u.Moods)
                .HasForeignKey(m => m.UserId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<PlanItemEntity>(b =>
        {
            b.HasIndex(p => new { p.UserId, p.Date });
            b.HasOne(p => p.User)
                .WithMany(u => u.Plans)
                .HasForeignKey(p => p.UserId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<DiaryEntryEntity>(b =>
        {
            b.HasIndex(d => new { d.UserId, d.At });
            b.HasOne(d => d.User)
                .WithMany(u => u.DiaryEntries)
                .HasForeignKey(d => d.UserId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<CapsuleEntity>(b =>
        {
            b.HasIndex(c => new { c.UserId, c.DeliverOn });
            b.HasOne(c => c.User)
                .WithMany(u => u.Capsules)
                .HasForeignKey(c => c.UserId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<PromptEntryEntity>(b =>
        {
            b.HasIndex(p => new { p.UserId, p.At });
            b.HasOne(p => p.User)
                .WithMany(u => u.Prompts)
                .HasForeignKey(p => p.UserId)
                .OnDelete(DeleteBehavior.Cascade);
        });
    }
}
