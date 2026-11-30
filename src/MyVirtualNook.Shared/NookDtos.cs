namespace MyVirtualNook.Shared;

public record MoodEntryDto(Guid Id, DateTime At, string Color, string Label, string Note, string? MediaUrl = null, string? MediaType = null);

public record CreateMoodRequest(string Color, string Label, string Note, string? MediaUrl = null, string? MediaType = null);

public record PlanItemDto(Guid Id, DateOnly Date, string Title, string Kind, bool Done);

public record CreatePlanRequest(DateOnly Date, string Title, string Kind);

public record UpdatePlanRequest(bool Done);

public record DiaryEntryDto(Guid Id, DateTime At, string Title, string Body);

public record CreateDiaryRequest(string Title, string Body);

public record DiaryLockDto(string Salt, string Hash);

public record SetDiaryLockRequest(string Salt, string Hash);

public record CapsuleDto(Guid Id, DateTime CreatedAt, DateOnly DeliverOn, string ToEmail, string Subject, string Body, string? AttachmentName = null, string? AttachmentData = null, DateTime? DeliverAt = null, DateTime? SentAt = null);

public record CreateCapsuleRequest(DateOnly DeliverOn, string ToEmail, string Subject, string Body, string? AttachmentName = null, string? AttachmentData = null, DateTime? DeliverAt = null);

public record PromptEntryDto(Guid Id, DateTime At, string Kind, string Prompt, string Response);

public record CreatePromptRequest(string Kind, string Prompt, string Response);

public record SendStripEmailRequest(string ToEmail, string? Subject, string? Message, string ImageData, string? FileName = null);
