using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using MyVirtualNook.Api.Auth;
using MyVirtualNook.Api.Data;
using MyVirtualNook.Api.Services;
using MyVirtualNook.Shared;

namespace MyVirtualNook.Api.Controllers;

[Authorize]
[ApiController]
[Route("api/nook")]
public class NookController(NookDbContext db, FutureMailSender mailSender) : ControllerBase
{
    Guid UserId => User.GetUserId();

    // ---------- Moods ----------

    [HttpGet("moods")]
    public async Task<ActionResult<List<MoodEntryDto>>> GetMoods() =>
        await db.Moods.AsNoTracking()
            .Where(m => m.UserId == UserId)
            .OrderByDescending(m => m.At)
            .Select(m => new MoodEntryDto(m.Id, m.At, m.Color, m.Label, m.Note, m.MediaUrl, m.MediaType))
            .ToListAsync();

    [HttpPost("moods")]
    public async Task<ActionResult<MoodEntryDto>> AddMood([FromBody] CreateMoodRequest req)
    {
        var entity = new MoodEntryEntity
        {
            Id = Guid.NewGuid(),
            UserId = UserId,
            At = DateTime.Now,
            Color = (req.Color ?? "").Trim(),
            Label = (req.Label ?? "").Trim(),
            Note = (req.Note ?? "").Trim(),
            MediaUrl = req.MediaUrl,
            MediaType = req.MediaType
        };
        db.Moods.Add(entity);
        await db.SaveChangesAsync();
        return Ok(new MoodEntryDto(entity.Id, entity.At, entity.Color, entity.Label, entity.Note, entity.MediaUrl, entity.MediaType));
    }

    [HttpDelete("moods/{id:guid}")]
    public async Task<IActionResult> DeleteMood(Guid id)
    {
        var entity = await db.Moods.FirstOrDefaultAsync(m => m.Id == id && m.UserId == UserId);
        if (entity is null) return NotFound();
        db.Moods.Remove(entity);
        await db.SaveChangesAsync();
        return NoContent();
    }

    // ---------- Planner ----------

    [HttpGet("planner")]
    public async Task<ActionResult<List<PlanItemDto>>> GetPlans() =>
        await db.Plans.AsNoTracking()
            .Where(p => p.UserId == UserId)
            .OrderBy(p => p.Date).ThenBy(p => p.Done)
            .Select(p => new PlanItemDto(p.Id, p.Date, p.Title, p.Kind, p.Done))
            .ToListAsync();

    [HttpPost("planner")]
    public async Task<ActionResult<PlanItemDto>> AddPlan([FromBody] CreatePlanRequest req)
    {
        if (string.IsNullOrWhiteSpace(req.Title))
            return BadRequest(new { message = "Title is required." });

        var entity = new PlanItemEntity
        {
            Id = Guid.NewGuid(),
            UserId = UserId,
            Date = req.Date,
            Title = req.Title.Trim(),
            Kind = string.IsNullOrWhiteSpace(req.Kind) ? "Plan" : req.Kind.Trim(),
            Done = false
        };
        db.Plans.Add(entity);
        await db.SaveChangesAsync();
        return Ok(new PlanItemDto(entity.Id, entity.Date, entity.Title, entity.Kind, entity.Done));
    }

    [HttpPatch("planner/{id:guid}")]
    public async Task<ActionResult<PlanItemDto>> UpdatePlan(Guid id, [FromBody] UpdatePlanRequest req)
    {
        var entity = await db.Plans.FirstOrDefaultAsync(p => p.Id == id && p.UserId == UserId);
        if (entity is null) return NotFound();
        entity.Done = req.Done;
        await db.SaveChangesAsync();
        return Ok(new PlanItemDto(entity.Id, entity.Date, entity.Title, entity.Kind, entity.Done));
    }

    [HttpDelete("planner/{id:guid}")]
    public async Task<IActionResult> DeletePlan(Guid id)
    {
        var entity = await db.Plans.FirstOrDefaultAsync(p => p.Id == id && p.UserId == UserId);
        if (entity is null) return NotFound();
        db.Plans.Remove(entity);
        await db.SaveChangesAsync();
        return NoContent();
    }

    // ---------- Diary & Lock ----------

    [HttpGet("diary/lock")]
    public async Task<ActionResult<DiaryLockDto?>> GetDiaryLock()
    {
        var user = await db.Users.AsNoTracking().FirstOrDefaultAsync(u => u.Id == UserId);
        if (user is null) return Unauthorized();
        if (string.IsNullOrEmpty(user.DiaryLockSalt) || string.IsNullOrEmpty(user.DiaryLockHash))
            return NoContent();
        return Ok(new DiaryLockDto(user.DiaryLockSalt, user.DiaryLockHash));
    }

    [HttpPut("diary/lock")]
    public async Task<IActionResult> SetDiaryLock([FromBody] SetDiaryLockRequest req)
    {
        var user = await db.Users.FirstOrDefaultAsync(u => u.Id == UserId);
        if (user is null) return Unauthorized();
        user.DiaryLockSalt = req.Salt;
        user.DiaryLockHash = req.Hash;
        await db.SaveChangesAsync();
        return NoContent();
    }

    [HttpDelete("diary/lock")]
    public async Task<IActionResult> ResetDiary()
    {
        var user = await db.Users.FirstOrDefaultAsync(u => u.Id == UserId);
        if (user is null) return Unauthorized();

        user.DiaryLockSalt = null;
        user.DiaryLockHash = null;

        var entries = await db.DiaryEntries.Where(d => d.UserId == UserId).ToListAsync();
        db.DiaryEntries.RemoveRange(entries);
        await db.SaveChangesAsync();
        return NoContent();
    }

    [HttpGet("diary")]
    public async Task<ActionResult<List<DiaryEntryDto>>> GetDiaryEntries() =>
        await db.DiaryEntries.AsNoTracking()
            .Where(d => d.UserId == UserId)
            .OrderByDescending(d => d.At)
            .Select(d => new DiaryEntryDto(d.Id, d.At, d.Title, d.Body))
            .ToListAsync();

    [HttpPost("diary")]
    public async Task<ActionResult<DiaryEntryDto>> AddDiaryEntry([FromBody] CreateDiaryRequest req)
    {
        if (string.IsNullOrWhiteSpace(req.Body))
            return BadRequest(new { message = "Body is required." });

        var entity = new DiaryEntryEntity
        {
            Id = Guid.NewGuid(),
            UserId = UserId,
            At = DateTime.Now,
            Title = (req.Title ?? "").Trim(),
            Body = req.Body.Trim()
        };
        db.DiaryEntries.Add(entity);
        await db.SaveChangesAsync();
        return Ok(new DiaryEntryDto(entity.Id, entity.At, entity.Title, entity.Body));
    }

    [HttpDelete("diary/{id:guid}")]
    public async Task<IActionResult> DeleteDiaryEntry(Guid id)
    {
        var entity = await db.DiaryEntries.FirstOrDefaultAsync(d => d.Id == id && d.UserId == UserId);
        if (entity is null) return NotFound();
        db.DiaryEntries.Remove(entity);
        await db.SaveChangesAsync();
        return NoContent();
    }

    // ---------- Future Mail ----------

    [HttpGet("mail")]
    public async Task<ActionResult<List<CapsuleDto>>> GetCapsules() =>
        await db.Capsules.AsNoTracking()
            .Where(c => c.UserId == UserId)
            .OrderBy(c => c.DeliverAt ?? c.DeliverOn.ToDateTime(TimeOnly.MinValue))
            .Select(c => new CapsuleDto(c.Id, c.CreatedAt, c.DeliverOn, c.ToEmail, c.Subject, c.Body, c.AttachmentName, c.AttachmentData, c.DeliverAt, c.SentAt))
            .ToListAsync();

    [HttpPost("mail")]
    public async Task<ActionResult<CapsuleDto>> AddCapsule([FromBody] CreateCapsuleRequest req)
    {
        if (string.IsNullOrWhiteSpace(req.ToEmail) || string.IsNullOrWhiteSpace(req.Body))
            return BadRequest(new { message = "Recipient email and letter body are required." });

        var deliverAtUtc = req.DeliverAt?.ToUniversalTime();
        var entity = new CapsuleEntity
        {
            Id = Guid.NewGuid(),
            UserId = UserId,
            CreatedAt = DateTime.Now,
            DeliverOn = req.DeliverOn,
            DeliverAt = deliverAtUtc,
            ToEmail = req.ToEmail.Trim(),
            Subject = (req.Subject ?? "").Trim(),
            Body = req.Body.Trim(),
            AttachmentName = req.AttachmentName,
            AttachmentData = req.AttachmentData
        };
        db.Capsules.Add(entity);
        await db.SaveChangesAsync();
        return Ok(new CapsuleDto(entity.Id, entity.CreatedAt, entity.DeliverOn, entity.ToEmail, entity.Subject, entity.Body, entity.AttachmentName, entity.AttachmentData, entity.DeliverAt, entity.SentAt));
    }

    [HttpDelete("mail/{id:guid}")]
    public async Task<IActionResult> DeleteCapsule(Guid id)
    {
        var entity = await db.Capsules.FirstOrDefaultAsync(c => c.Id == id && c.UserId == UserId);
        if (entity is null) return NotFound();
        db.Capsules.Remove(entity);
        await db.SaveChangesAsync();
        return NoContent();
    }

    [AllowAnonymous]
    [HttpPost("send-strip")]
    public async Task<IActionResult> SendStripEmail([FromBody] SendStripEmailRequest req, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(req.ToEmail) || !req.ToEmail.Contains('@'))
            return BadRequest(new { message = "Please enter a valid email address." });
        if (string.IsNullOrWhiteSpace(req.ImageData))
            return BadRequest(new { message = "Photo strip image is missing." });
        if (!mailSender.IsConfigured)
            return StatusCode(503, new { message = "Email delivery is not configured on the server yet." });

        try
        {
            await mailSender.SendStripEmailAsync(req.ToEmail.Trim(), req.Subject, req.Message, req.ImageData, req.FileName, ct);
            return Ok(new { message = "Photo strip sent!" });
        }
        catch (Exception ex)
        {
            return StatusCode(500, new { message = "Failed to send email: " + ex.Message });
        }
    }

    // ---------- Prompts ----------

    [HttpGet("prompts")]
    public async Task<ActionResult<List<PromptEntryDto>>> GetPrompts() =>
        await db.Prompts.AsNoTracking()
            .Where(p => p.UserId == UserId)
            .OrderByDescending(p => p.At)
            .Select(p => new PromptEntryDto(p.Id, p.At, p.Kind, p.Prompt, p.Response))
            .ToListAsync();

    [HttpPost("prompts")]
    public async Task<ActionResult<PromptEntryDto>> AddPrompt([FromBody] CreatePromptRequest req)
    {
        if (string.IsNullOrWhiteSpace(req.Response))
            return BadRequest(new { message = "Response is required." });

        var entity = new PromptEntryEntity
        {
            Id = Guid.NewGuid(),
            UserId = UserId,
            At = DateTime.Now,
            Kind = string.IsNullOrWhiteSpace(req.Kind) ? "Daily" : req.Kind.Trim(),
            Prompt = (req.Prompt ?? "").Trim(),
            Response = req.Response.Trim()
        };
        db.Prompts.Add(entity);
        await db.SaveChangesAsync();
        return Ok(new PromptEntryDto(entity.Id, entity.At, entity.Kind, entity.Prompt, entity.Response));
    }

    [HttpDelete("prompts/{id:guid}")]
    public async Task<IActionResult> DeletePrompt(Guid id)
    {
        var entity = await db.Prompts.FirstOrDefaultAsync(p => p.Id == id && p.UserId == UserId);
        if (entity is null) return NotFound();
        db.Prompts.Remove(entity);
        await db.SaveChangesAsync();
        return NoContent();
    }
}
