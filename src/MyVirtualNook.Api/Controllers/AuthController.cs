using System.ComponentModel.DataAnnotations;
using System.Security.Cryptography;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using MyVirtualNook.Api.Auth;
using MyVirtualNook.Api.Data;
using MyVirtualNook.Api.Services;
using MyVirtualNook.Shared;

namespace MyVirtualNook.Api.Controllers;

[ApiController]
[Route("api/auth")]
public class AuthController(NookDbContext db, IPasswordHasher<NookUser> hasher, FutureMailSender mailSender) : ControllerBase
{
    static readonly EmailAddressAttribute EmailValidator = new();

    [HttpPost("register")]
    public async Task<ActionResult<AuthResponse>> Register([FromBody] RegisterRequest request)
    {
        var displayName = (request.DisplayName ?? "").Trim();
        var email = (request.Email ?? "").Trim().ToLowerInvariant();
        var password = request.Password ?? "";

        if (displayName.Length is < 2 or > 60)
            return BadRequest(new { message = "Display name must be between 2 and 60 characters." });

        if (string.IsNullOrWhiteSpace(email) || email.Length > 256 || !EmailValidator.IsValid(email))
            return BadRequest(new { message = "Please enter a valid email address." });

        if (password.Length < 6)
            return BadRequest(new { message = "Password must be at least 6 characters." });

        if (await db.Users.AnyAsync(u => u.Email == email))
            return Conflict(new { message = "An account with this email already exists." });

        var user = new NookUser
        {
            Id = Guid.NewGuid(),
            Email = email,
            DisplayName = displayName,
            CreatedAt = DateTime.UtcNow
        };
        user.PasswordHash = hasher.HashPassword(user, password);

        var token = await CreateSessionAsync(user);
        db.Users.Add(user);
        await db.SaveChangesAsync();

        return Ok(new AuthResponse(token, ToDto(user)));
    }

    [HttpPost("login")]
    public async Task<ActionResult<AuthResponse>> Login([FromBody] LoginRequest request)
    {
        var email = (request.Email ?? "").Trim().ToLowerInvariant();
        var password = request.Password ?? "";

        if (string.IsNullOrWhiteSpace(email) || string.IsNullOrWhiteSpace(password))
            return BadRequest(new { message = "Email and password are required." });

        var user = await db.Users.FirstOrDefaultAsync(u => u.Email == email);
        if (user is null)
            return Unauthorized(new { message = "Invalid email or password." });

        var result = hasher.VerifyHashedPassword(user, user.PasswordHash, password);
        if (result == PasswordVerificationResult.Failed)
            return Unauthorized(new { message = "Invalid email or password." });

        if (result == PasswordVerificationResult.SuccessRehashNeeded)
            user.PasswordHash = hasher.HashPassword(user, password);

        // Clean up expired sessions for this user
        var now = DateTime.UtcNow;
        var expired = await db.Sessions
            .Where(s => s.UserId == user.Id && s.ExpiresAt <= now)
            .ToListAsync();
        if (expired.Count > 0)
            db.Sessions.RemoveRange(expired);

        var token = await CreateSessionAsync(user);
        await db.SaveChangesAsync();

        return Ok(new AuthResponse(token, ToDto(user)));
    }

    [HttpPost("forgot-password")]
    public async Task<IActionResult> ForgotPassword([FromBody] ForgotPasswordRequest request, CancellationToken ct)
    {
        var email = (request.Email ?? "").Trim().ToLowerInvariant();
        if (string.IsNullOrWhiteSpace(email) || !EmailValidator.IsValid(email))
            return BadRequest(new { message = "Please enter a valid email address." });

        if (!mailSender.IsConfigured)
            return StatusCode(503, new { message = "Email delivery is not configured on the server yet." });

        var user = await db.Users.FirstOrDefaultAsync(u => u.Email == email, ct);
        if (user is not null)
        {
            var code = RandomNumberGenerator.GetInt32(100000, 1000000).ToString();
            user.ResetCodeHash = TokenHelper.HashToken(code);
            user.ResetCodeExpiresAt = DateTime.UtcNow.AddMinutes(15);
            await db.SaveChangesAsync(ct);

            try
            {
                await mailSender.SendPasswordResetCodeAsync(user.Email, user.DisplayName, code, ct);
            }
            catch (Exception ex)
            {
                return StatusCode(500, new { message = "Failed to send reset email: " + ex.Message });
            }
        }

        return Ok(new { message = "If an account exists for that email, we sent a 6-digit reset code." });
    }

    [HttpPost("reset-password")]
    public async Task<ActionResult<AuthResponse>> ResetPassword([FromBody] ResetPasswordRequest request)
    {
        var email = (request.Email ?? "").Trim().ToLowerInvariant();
        var code = (request.Code ?? "").Trim();
        var newPassword = request.NewPassword ?? "";

        if (string.IsNullOrWhiteSpace(email) || string.IsNullOrWhiteSpace(code))
            return BadRequest(new { message = "Email and reset code are required." });

        if (newPassword.Length < 6)
            return BadRequest(new { message = "Password must be at least 6 characters." });

        var user = await db.Users.FirstOrDefaultAsync(u => u.Email == email);
        var codeHash = TokenHelper.HashToken(code);
        if (user is null ||
            string.IsNullOrEmpty(user.ResetCodeHash) ||
            user.ResetCodeExpiresAt is null ||
            user.ResetCodeExpiresAt <= DateTime.UtcNow ||
            user.ResetCodeHash != codeHash)
        {
            return BadRequest(new { message = "That reset code is invalid or expired." });
        }

        user.PasswordHash = hasher.HashPassword(user, newPassword);
        user.ResetCodeHash = null;
        user.ResetCodeExpiresAt = null;

        var token = await CreateSessionAsync(user);
        await db.SaveChangesAsync();

        return Ok(new AuthResponse(token, ToDto(user)));
    }

    [Authorize]
    [HttpPost("logout")]
    public async Task<IActionResult> Logout()
    {
        var sessionIdRaw = User.FindFirst("session_id")?.Value;
        if (Guid.TryParse(sessionIdRaw, out var sessionId))
        {
            var session = await db.Sessions.FindAsync(sessionId);
            if (session is not null)
            {
                db.Sessions.Remove(session);
                await db.SaveChangesAsync();
            }
        }
        return NoContent();
    }

    [Authorize]
    [HttpGet("me")]
    public async Task<ActionResult<UserDto>> Me()
    {
        var userId = User.GetUserId();
        var user = await db.Users.AsNoTracking().FirstOrDefaultAsync(u => u.Id == userId);
        return user is null ? Unauthorized() : Ok(ToDto(user));
    }

    async Task<string> CreateSessionAsync(NookUser user)
    {
        var token = TokenHelper.GenerateToken();
        db.Sessions.Add(new UserSession
        {
            Id = Guid.NewGuid(),
            UserId = user.Id,
            TokenHash = TokenHelper.HashToken(token),
            CreatedAt = DateTime.UtcNow,
            ExpiresAt = DateTime.UtcNow.AddDays(30)
        });
        return await Task.FromResult(token);
    }

    static UserDto ToDto(NookUser u) =>
        new(u.Id, u.DisplayName, u.Email, !string.IsNullOrEmpty(u.DiaryLockHash));
}
