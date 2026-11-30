using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using MyVirtualNook.Shared;

namespace MyVirtualNook.Client.Services;

public record AuthResult(bool Ok, string? Error = null);

public class AuthService(HttpClient http, LocalStore store)
{
    const string TokenKey = "nook.auth.token";

    static readonly JsonSerializerOptions JsonOpts = new(JsonSerializerDefaults.Web);

    Task? _initTask;

    public UserDto? CurrentUser { get; private set; }
    public bool IsAuthenticated => CurrentUser is not null;
    public bool IsInitialized { get; private set; }

    public event Action? OnChange;

    public Task EnsureInitializedAsync() => _initTask ??= InitializeCoreAsync();

    async Task InitializeCoreAsync()
    {
        try
        {
            var token = await store.GetAsync<string?>(TokenKey, null);
            if (!string.IsNullOrWhiteSpace(token))
            {
                http.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);
                var resp = await http.GetAsync("api/auth/me");
                if (resp.IsSuccessStatusCode)
                {
                    CurrentUser = await resp.Content.ReadFromJsonAsync<UserDto>(JsonOpts);
                }
                else if (resp.StatusCode == HttpStatusCode.Unauthorized)
                {
                    await ClearSessionAsync();
                }
            }
        }
        catch
        {
            // API might be offline; keep guest mode available without crashing the client
        }
        finally
        {
            IsInitialized = true;
            Notify();
        }
    }

    public async Task<AuthResult> LoginAsync(string email, string password)
    {
        try
        {
            var resp = await http.PostAsJsonAsync("api/auth/login", new LoginRequest(email, password));
            if (!resp.IsSuccessStatusCode)
                return new AuthResult(false, await ReadErrorAsync(resp, "Could not sign in."));

            var data = await resp.Content.ReadFromJsonAsync<AuthResponse>(JsonOpts);
            if (data is null)
                return new AuthResult(false, "Unexpected response from server.");

            await SetSessionAsync(data);
            return new AuthResult(true);
        }
        catch
        {
            return new AuthResult(false, "Couldn't reach the Nook API server. Make sure the API is running.");
        }
    }

    public async Task<AuthResult> ForgotPasswordAsync(string email)
    {
        try
        {
            var resp = await http.PostAsJsonAsync("api/auth/forgot-password", new ForgotPasswordRequest(email));
            if (!resp.IsSuccessStatusCode)
                return new AuthResult(false, await ReadErrorAsync(resp, "Could not send reset code."));
            return new AuthResult(true);
        }
        catch
        {
            return new AuthResult(false, "Couldn't reach the Nook API server. Make sure the API is running.");
        }
    }

    public async Task<AuthResult> ResetPasswordAsync(string email, string code, string newPassword)
    {
        try
        {
            var resp = await http.PostAsJsonAsync("api/auth/reset-password", new ResetPasswordRequest(email, code, newPassword));
            if (!resp.IsSuccessStatusCode)
                return new AuthResult(false, await ReadErrorAsync(resp, "Could not reset password."));

            var data = await resp.Content.ReadFromJsonAsync<AuthResponse>(JsonOpts);
            if (data is null)
                return new AuthResult(false, "Unexpected response from server.");

            await SetSessionAsync(data);
            return new AuthResult(true);
        }
        catch
        {
            return new AuthResult(false, "Couldn't reach the Nook API server. Make sure the API is running.");
        }
    }

    public async Task<AuthResult> RegisterAsync(string displayName, string email, string password)
    {
        try
        {
            var resp = await http.PostAsJsonAsync("api/auth/register", new RegisterRequest(displayName, email, password));
            if (!resp.IsSuccessStatusCode)
                return new AuthResult(false, await ReadErrorAsync(resp, "Could not create account."));

            var data = await resp.Content.ReadFromJsonAsync<AuthResponse>(JsonOpts);
            if (data is null)
                return new AuthResult(false, "Unexpected response from server.");

            await SetSessionAsync(data);
            return new AuthResult(true);
        }
        catch
        {
            return new AuthResult(false, "Couldn't reach the Nook API server. Make sure the API is running.");
        }
    }

    public async Task LogoutAsync()
    {
        try
        {
            if (http.DefaultRequestHeaders.Authorization is not null)
                await http.PostAsync("api/auth/logout", null);
        }
        catch
        {
            // Ignore network errors when clearing local session
        }
        finally
        {
            await ClearSessionAsync();
            Notify();
        }
    }

    async Task SetSessionAsync(AuthResponse auth)
    {
        await store.SetAsync(TokenKey, auth.Token);
        http.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", auth.Token);
        CurrentUser = auth.User;
        IsInitialized = true;
        Notify();
    }

    async Task ClearSessionAsync()
    {
        await store.RemoveAsync(TokenKey);
        http.DefaultRequestHeaders.Authorization = null;
        CurrentUser = null;
    }

    static async Task<string> ReadErrorAsync(HttpResponseMessage resp, string fallback)
    {
        try
        {
            var body = await resp.Content.ReadFromJsonAsync<ErrorPayload>(JsonOpts);
            if (!string.IsNullOrWhiteSpace(body?.Message))
                return body.Message;
        }
        catch
        {
        }
        return fallback;
    }

    void Notify() => OnChange?.Invoke();

    sealed record ErrorPayload(string? Message);
}
