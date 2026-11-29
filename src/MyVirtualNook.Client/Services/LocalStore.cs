using System.Text.Json;
using Microsoft.JSInterop;

namespace MyVirtualNook.Client.Services;

/// <summary>
/// Saves things in the browser's localStorage. Everything stays on this device for now.
/// When the API exists, pages will call the API instead and only this class's callers change.
/// </summary>
public class LocalStore(IJSRuntime js)
{
    static readonly JsonSerializerOptions Options = new(JsonSerializerDefaults.Web);

    public async Task<T> GetAsync<T>(string key, T fallback)
    {
        try
        {
            var json = await js.InvokeAsync<string?>("localStorage.getItem", key);
            return json is null ? fallback : JsonSerializer.Deserialize<T>(json, Options) ?? fallback;
        }
        catch
        {
            return fallback;
        }
    }

    public async Task SetAsync<T>(string key, T value) =>
        await js.InvokeVoidAsync("localStorage.setItem", key, JsonSerializer.Serialize(value, Options));

    public async Task RemoveAsync(string key) =>
        await js.InvokeVoidAsync("localStorage.removeItem", key);
}
