using System.Net;
using System.Net.Mail;
using System.Net.Mime;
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
}

public class FutureMailSender(IOptions<SmtpOptions> options, ILogger<FutureMailSender> logger)
{
    public bool IsConfigured =>
        !string.IsNullOrWhiteSpace(options.Value.Username) &&
        !string.IsNullOrWhiteSpace(options.Value.Password);

    public async Task SendCapsuleAsync(CapsuleEntity capsule, CancellationToken ct = default)
    {
        var cfg = options.Value;
        if (!IsConfigured)
        {
            logger.LogWarning("SMTP credentials are not configured; skipping capsule {Id}.", capsule.Id);
            return;
        }

        using var msg = new MailMessage
        {
            From = new MailAddress(cfg.Username, cfg.FromName),
            Subject = string.IsNullOrWhiteSpace(capsule.Subject)
                ? "A Future Mail letter from My Virtual Nook"
                : capsule.Subject,
            Body = $"""
                Hello!

                A Future Mail time capsule sealed on {capsule.CreatedAt:MMMM d, yyyy} has arrived for you:

                ----------------------------------------
                {capsule.Body}
                ----------------------------------------

                With warmth,
                My Virtual Nook
                """,
            IsBodyHtml = false,
        };
        msg.To.Add(capsule.ToEmail);

        MemoryStream? attachmentStream = null;
        if (!string.IsNullOrWhiteSpace(capsule.AttachmentName) &&
            !string.IsNullOrWhiteSpace(capsule.AttachmentData))
        {
            var base64 = capsule.AttachmentData;
            var commaIdx = base64.IndexOf(',');
            if (commaIdx >= 0) base64 = base64[(commaIdx + 1)..];
            var bytes = Convert.FromBase64String(base64);
            attachmentStream = new MemoryStream(bytes);
            msg.Attachments.Add(new Attachment(attachmentStream, capsule.AttachmentName, MediaTypeNames.Application.Pdf));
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
