using System.ComponentModel.DataAnnotations;

namespace MyVirtualNook.Api.Data;

public class NookUser
{
    public Guid Id { get; set; }

    [MaxLength(256)]
    public string Email { get; set; } = "";

    [MaxLength(60)]
    public string DisplayName { get; set; } = "";

    public string PasswordHash { get; set; } = "";

    [MaxLength(128)]
    public string? DiaryLockSalt { get; set; }

    [MaxLength(128)]
    public string? DiaryLockHash { get; set; }

    [MaxLength(128)]
    public string? ResetCodeHash { get; set; }

    public DateTime? ResetCodeExpiresAt { get; set; }

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    public ICollection<UserSession> Sessions { get; set; } = [];
    public ICollection<MoodEntryEntity> Moods { get; set; } = [];
    public ICollection<PlanItemEntity> Plans { get; set; } = [];
    public ICollection<DiaryEntryEntity> DiaryEntries { get; set; } = [];
    public ICollection<CapsuleEntity> Capsules { get; set; } = [];
    public ICollection<PromptEntryEntity> Prompts { get; set; } = [];
}

public class UserSession
{
    public Guid Id { get; set; }
    public Guid UserId { get; set; }
    public NookUser User { get; set; } = null!;

    [MaxLength(128)]
    public string TokenHash { get; set; } = "";

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime ExpiresAt { get; set; }
}

public class MoodEntryEntity
{
    public Guid Id { get; set; }
    public Guid UserId { get; set; }
    public NookUser User { get; set; } = null!;

    public DateTime At { get; set; }

    [MaxLength(16)]
    public string Color { get; set; } = "";

    [MaxLength(40)]
    public string Label { get; set; } = "";

    [MaxLength(1000)]
    public string Note { get; set; } = "";

    public string? MediaUrl { get; set; }

    [MaxLength(16)]
    public string? MediaType { get; set; }
}

public class PlanItemEntity
{
    public Guid Id { get; set; }
    public Guid UserId { get; set; }
    public NookUser User { get; set; } = null!;

    public DateOnly Date { get; set; }

    [MaxLength(120)]
    public string Title { get; set; } = "";

    [MaxLength(24)]
    public string Kind { get; set; } = "Plan";

    public bool Done { get; set; }
}

public class DiaryEntryEntity
{
    public Guid Id { get; set; }
    public Guid UserId { get; set; }
    public NookUser User { get; set; } = null!;

    public DateTime At { get; set; }

    [MaxLength(100)]
    public string Title { get; set; } = "";

    public string Body { get; set; } = "";
}

public class CapsuleEntity
{
    public Guid Id { get; set; }
    public Guid UserId { get; set; }
    public NookUser User { get; set; } = null!;

    public DateTime CreatedAt { get; set; }
    public DateOnly DeliverOn { get; set; }
    public DateTime? DeliverAt { get; set; }

    [MaxLength(256)]
    public string ToEmail { get; set; } = "";

    [MaxLength(120)]
    public string Subject { get; set; } = "";

    public string Body { get; set; } = "";

    [MaxLength(200)]
    public string? AttachmentName { get; set; }

    public string? AttachmentData { get; set; }

    public DateTime? SentAt { get; set; }
}

public class PromptEntryEntity
{
    public Guid Id { get; set; }
    public Guid UserId { get; set; }
    public NookUser User { get; set; } = null!;

    public DateTime At { get; set; }

    [MaxLength(24)]
    public string Kind { get; set; } = "Daily";

    [MaxLength(400)]
    public string Prompt { get; set; } = "";

    public string Response { get; set; } = "";
}
