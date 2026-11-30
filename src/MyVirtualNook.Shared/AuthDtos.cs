namespace MyVirtualNook.Shared;

public record RegisterRequest(string DisplayName, string Email, string Password);

public record LoginRequest(string Email, string Password);

public record UserDto(Guid Id, string DisplayName, string Email, bool HasDiaryLock);

public record AuthResponse(string Token, UserDto User);

public record ForgotPasswordRequest(string Email);

public record ResetPasswordRequest(string Email, string Code, string NewPassword);
