using System.ComponentModel.DataAnnotations;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using MyVirtualNook.Api.Auth;
using MyVirtualNook.Api.Data;
using MyVirtualNook.Shared;

namespace MyVirtualNook.Api.Controllers;

[ApiController]
[Route("api/auth")]
public class AuthController(NookDbContext db, IPasswordHasher<NookUser> hasher) : ControllerBase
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
