using Microsoft.AspNetCore.Components.Web;
using Microsoft.AspNetCore.Components.WebAssembly.Hosting;
using MyVirtualNook.Client;
using MyVirtualNook.Client.Services;

var builder = WebAssemblyHostBuilder.CreateDefault(args);
builder.RootComponents.Add<App>("#app");
builder.RootComponents.Add<HeadOutlet>("head::after");

var configuredApi = builder.Configuration["ApiBaseUrl"];
Uri apiBaseUri;
if (!string.IsNullOrWhiteSpace(configuredApi))
{
    apiBaseUri = new Uri(configuredApi.TrimEnd('/') + "/");
}
else
{
    var hostUri = new Uri(builder.HostEnvironment.BaseAddress);
    var isLocalDev = hostUri.Host is "localhost" or "127.0.0.1";
    apiBaseUri = isLocalDev && hostUri.Port is 5297 or 7284
        ? new Uri(hostUri.Scheme == "https" ? "https://localhost:7283/" : "http://localhost:5279/")
        : hostUri;
}

builder.Services.AddScoped(_ => new HttpClient { BaseAddress = apiBaseUri });
builder.Services.AddScoped<LocalStore>();
builder.Services.AddScoped<AuthService>();
builder.Services.AddScoped<NookService>();

await builder.Build().RunAsync();
