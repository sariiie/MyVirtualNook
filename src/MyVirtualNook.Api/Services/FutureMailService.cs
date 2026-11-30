using System.Net;
using System.Net.Http.Json;
using System.Net.Mail;
using System.Net.Mime;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using MyVirtualNook.Api.Data;

namespace MyVirtualNook.Api.Services;

public class SmtpOptions
{
    public string Host { get; set; } = "smtp.gmail.com";
    public int Port { get; set; } = 587;
    public string Username { get; set; } = "";
    public string Password { get; set; } = "";
    public string FromName { get; set; } = "My Virtual Nook";
    public string WebhookUrl { get; set; } = "";
    public string WebhookSecret { get; set; } = "";
}

public class FutureMailSender(IOptions<SmtpOptions> options, ILogger<FutureMailSender> logger)
{
    private static readonly HttpClient WebhookHttp = new() { Timeout = TimeSpan.FromSeconds(30) };

    public bool HasWebhook => !string.IsNullOrWhiteSpace(options.Value.WebhookUrl);

    public bool HasSmtp =>
        !string.IsNullOrWhiteSpace(options.Value.Username) &&
        !string.IsNullOrWhiteSpace(options.Value.Password);

    public bool IsConfigured => HasWebhook || HasSmtp;

    public async Task SendCapsuleAsync(CapsuleEntity capsule, CancellationToken ct = default)
    {
        if (!IsConfigured)
        {
            logger.LogWarning("SMTP credentials are not configured; skipping capsule {Id}.", capsule.Id);
            return;
        }

        var subject = string.IsNullOrWhiteSpace(capsule.Subject)
            ? "A Future Mail letter from My Virtual Nook"
            : capsule.Subject;
        var body = $"""
            Hello!

            A Future Mail time capsule sealed on {capsule.CreatedAt:MMMM d, yyyy} has arrived for you:

            ----------------------------------------
            {capsule.Body}
            ----------------------------------------

            With warmth,
            My Virtual Nook
            """;

        await SendEmailWithAttachmentAsync(capsule.ToEmail, subject, body, capsule.AttachmentName, capsule.AttachmentData, ct);
    }

    public async Task SendStripEmailAsync(string toEmail, string? subject, string? message, string imageData, string? fileName, CancellationToken ct = default)
    {
        var finalSubject = string.IsNullOrWhiteSpace(subject)
            ? "Your photo strip from My Virtual Nook"
            : subject.Trim();
        var note = string.IsNullOrWhiteSpace(message)
            ? "Here is your cozy photo strip from My Virtual Nook!"
            : message.Trim();
        var body = $"""
            Hello!

            {note}

            Your photo strip is attached below.

            With warmth,
            My Virtual Nook
            """;

        var name = string.IsNullOrWhiteSpace(fileName) ? "my-virtual-nook-strip.png" : fileName.Trim();
        await SendEmailWithAttachmentAsync(toEmail, finalSubject, body, name, imageData, ct);
    }

    public async Task SendPasswordResetCodeAsync(string toEmail, string displayName, string code, CancellationToken ct = default)
    {
        var greeting = string.IsNullOrWhiteSpace(displayName) ? "Hello!" : $"Hi {displayName},";
        var body = $"""
            {greeting}

            We received a request to reset your My Virtual Nook password.
            Your 6-digit verification code is:

            {code}

            This code expires in 15 minutes. If you didn't request this, you can safely ignore this email.

            With warmth,
            My Virtual Nook
            """;

        await SendEmailWithAttachmentAsync(toEmail, "Your My Virtual Nook password reset code", body, null, null, ct);
    }

    private async Task SendEmailWithAttachmentAsync(
        string toEmail,
        string subject,
        string body,
        string? attachmentName,
        string? attachmentData,
        CancellationToken ct)
    {
        if (HasWebhook)
        {
            await SendViaWebhookAsync(toEmail, subject, body, attachmentName, attachmentData, ct);
            return;
        }

        var cfg = options.Value;
        using var msg = new MailMessage
        {
            From = new MailAddress(cfg.Username, cfg.FromName),
            Subject = subject,
            Body = body,
            IsBodyHtml = false,
        };
        msg.To.Add(toEmail);

        MemoryStream? attachmentStream = null;
        if (!string.IsNullOrWhiteSpace(attachmentName) &&
            !string.IsNullOrWhiteSpace(attachmentData))
        {
            var mediaType = ResolveAttachmentMediaType(attachmentName, attachmentData);
            var bytes = Convert.FromBase64String(StripDataUriPrefix(attachmentData));
            attachmentStream = new MemoryStream(bytes);
            msg.Attachments.Add(new Attachment(attachmentStream, attachmentName, mediaType));
        }

        try
        {
            using var client = new SmtpClient(cfg.Host, cfg.Port)
            {
                EnableSsl = true,
                Credentials = new NetworkCredential(cfg.Username, cfg.Password),
                DeliveryMethod = SmtpDeliveryMethod.Network,
            };
            await client.SendMailAsync(msg, ct);
        }
        finally
        {
            attachmentStream?.Dispose();
        }
    }

    private async Task SendViaWebhookAsync(
        string toEmail,
        string subject,
        string body,
        string? attachmentName,
        string? attachmentData,
        CancellationToken ct)
    {
        var cfg = options.Value;
        var hasAttachment = !string.IsNullOrWhiteSpace(attachmentName) && !string.IsNullOrWhiteSpace(attachmentData);

        var payload = new
        {
            secret = cfg.WebhookSecret,
            to = toEmail,
            subject,
            body,
            fromName = cfg.FromName,
            attachmentName = hasAttachment ? attachmentName : null,
            attachmentMediaType = hasAttachment ? ResolveAttachmentMediaType(attachmentName!, attachmentData!) : null,
            attachmentBase64 = hasAttachment ? StripDataUriPrefix(attachmentData!) : null,
        };

        using var resp = await WebhookHttp.PostAsJsonAsync(cfg.WebhookUrl.Trim(), payload, ct);
        var responseText = await resp.Content.ReadAsStringAsync(ct);

        if (resp.RequestMessage?.RequestUri?.Host.Contains("accounts.google.com", StringComparison.OrdinalIgnoreCase) == true)
            throw new InvalidOperationException("Email webhook redirected to Google login. Deploy the Apps Script with 'Who has access: Anyone'.");

        if (!resp.IsSuccessStatusCode)
            throw new InvalidOperationException($"Email webhook returned HTTP {(int)resp.StatusCode}: {responseText}");

        if (responseText.TrimStart().StartsWith('{'))
        {
            using var doc = JsonDocument.Parse(responseText);
            if (doc.RootElement.TryGetProperty("ok", out var okProp) && !okProp.GetBoolean())
            {
                var err = doc.RootElement.TryGetProperty("error", out var errProp) ? errProp.GetString() : "Unknown error";
                throw new InvalidOperationException($"Email webhook error: {err}");
            }
        }
    }

    private static string StripDataUriPrefix(string data)
    {
        var commaIdx = data.IndexOf(',');
        return commaIdx >= 0 ? data[(commaIdx + 1)..] : data;
    }

    private static string ResolveAttachmentMediaType(string attachmentName, string attachmentData)
    {
        if (attachmentName.EndsWith(".png", StringComparison.OrdinalIgnoreCase) ||
            attachmentData.StartsWith("data:image/png", StringComparison.OrdinalIgnoreCase))
            return "image/png";

        if (attachmentName.EndsWith(".jpg", StringComparison.OrdinalIgnoreCase) ||
            attachmentName.EndsWith(".jpeg", StringComparison.OrdinalIgnoreCase) ||
            attachmentData.StartsWith("data:image/jpeg", StringComparison.OrdinalIgnoreCase))
            return MediaTypeNames.Image.Jpeg;

        if (attachmentName.EndsWith(".gif", StringComparison.OrdinalIgnoreCase) ||
            attachmentData.StartsWith("data:image/gif", StringComparison.OrdinalIgnoreCase))
            return MediaTypeNames.Image.Gif;

        if (attachmentName.EndsWith(".webp", StringComparison.OrdinalIgnoreCase) ||
            attachmentData.StartsWith("data:image/webp", StringComparison.OrdinalIgnoreCase))
            return "image/webp";

        return MediaTypeNames.Application.Pdf;
    }
}

public class FutureMailDeliveryWorker(
    IServiceScopeFactory scopeFactory,
    FutureMailSender sender,
    ILogger<FutureMailDeliveryWorker> logger) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        // Short initial delay so startup/migrations finish first
        await Task.Delay(TimeSpan.FromSeconds(15), stoppingToken);

        while (!stoppingToken.IsCancellationRequested)
        {
            try
            {
                if (sender.IsConfigured)
                    await DeliverDueCapsulesAsync(stoppingToken);
            }
            catch (Exception ex) when (ex is not OperationCanceledException)
            {
                logger.LogError(ex, "Error while delivering due Future Mail capsules.");
            }

            await Task.Delay(TimeSpan.FromSeconds(30), stoppingToken);
        }
    }

    private async Task DeliverDueCapsulesAsync(CancellationToken ct)
    {
        using var scope = scopeFactory.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<NookDbContext>();
        var nowUtc = DateTime.UtcNow;
        var today = DateOnly.FromDateTime(nowUtc);

        var due = await db.Capsules
            .Where(c => c.SentAt == null && ((c.DeliverAt != null && c.DeliverAt <= nowUtc) || (c.DeliverAt == null && c.DeliverOn <= today)))
            .ToListAsync(ct);

        foreach (var capsule in due)
        {
            try
            {
                await sender.SendCapsuleAsync(capsule, ct);
                capsule.SentAt = DateTime.UtcNow;
                await db.SaveChangesAsync(ct);
                logger.LogInformation("Delivered Future Mail capsule {Id} to {ToEmail}.", capsule.Id, capsule.ToEmail);
            }
            catch (Exception ex)
            {
                logger.LogError(ex, "Failed to deliver Future Mail capsule {Id} to {ToEmail}.", capsule.Id, capsule.ToEmail);
            }
        }
    }
}
