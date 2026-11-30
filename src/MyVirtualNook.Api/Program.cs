using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.ResponseCompression;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Storage;
using MyVirtualNook.Api.Auth;
using MyVirtualNook.Api.Data;
using MyVirtualNook.Api.Hubs;
using MyVirtualNook.Api.Services;

AppContext.SetSwitch("Npgsql.EnableLegacyTimestampBehavior", true);

var builder = WebApplication.CreateBuilder(args);

var connectionString = builder.Configuration.GetConnectionString("DefaultConnection")
    ?? throw new InvalidOperationException("Missing DefaultConnection connection string.");
builder.Services.AddDbContext<NookDbContext>(options => options.UseNpgsql(connectionString));

builder.Services.AddScoped<IPasswordHasher<NookUser>, PasswordHasher<NookUser>>();
builder.Services
    .AddAuthentication(TokenHelper.SchemeName)
    .AddScheme<AuthenticationSchemeOptions, NookSessionAuthenticationHandler>(TokenHelper.SchemeName, _ => { });
builder.Services.AddAuthorization();
builder.Services.AddControllers();
builder.Services.AddSignalR();
builder.Services.Configure<SmtpOptions>(builder.Configuration.GetSection("Smtp"));
builder.Services.AddSingleton<FutureMailSender>();
builder.Services.AddHostedService<FutureMailDeliveryWorker>();

// Compress responses — serves pre-compressed Blazor WASM .br files (~75% smaller)
builder.Services.AddResponseCompression(opts =>
{
    opts.EnableForHttps = true;
    opts.Providers.Add<BrotliCompressionProvider>();
    opts.Providers.Add<GzipCompressionProvider>();
    opts.MimeTypes = ResponseCompressionDefaults.MimeTypes.Concat(
        ["application/octet-stream", "application/wasm"]);
});

builder.Services.AddCors(options => options.AddPolicy("nook", policy => policy
    .SetIsOriginAllowed(origin =>
    {
        var uri = new Uri(origin);
        return uri.Host is "localhost" or "127.0.0.1"
            || uri.Host.EndsWith(".railway.app")
            || uri.Host.EndsWith(".netlify.app");
    })
    .AllowAnyHeader()
    .AllowAnyMethod()
    .AllowCredentials()));

var app = builder.Build();

using (var scope = app.Services.CreateScope())
{
    var db = scope.ServiceProvider.GetRequiredService<NookDbContext>();
    // EnsureCreated() skips table creation in Supabase because built-in schemas (auth, storage, etc.) already contain tables.
    var hasUsersTable = await db.Database
        .SqlQueryRaw<int>("SELECT COUNT(*)::int AS \"Value\" FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'Users'")
        .SingleAsync();
    if (hasUsersTable == 0)
    {
        await db.GetService<IRelationalDatabaseCreator>().CreateTablesAsync();
    }
    else
    {
        // Add new columns to existing Supabase tables if they don't exist yet
        await db.Database.ExecuteSqlRawAsync(@"
            ALTER TABLE ""Users"" ADD COLUMN IF NOT EXISTS ""ResetCodeHash"" character varying(128);
            ALTER TABLE ""Users"" ADD COLUMN IF NOT EXISTS ""ResetCodeExpiresAt"" timestamp without time zone;
            ALTER TABLE ""Moods"" ADD COLUMN IF NOT EXISTS ""MediaUrl"" text;
            ALTER TABLE ""Moods"" ADD COLUMN IF NOT EXISTS ""MediaType"" character varying(16);
            ALTER TABLE ""Capsules"" ADD COLUMN IF NOT EXISTS ""AttachmentName"" character varying(200);
            ALTER TABLE ""Capsules"" ADD COLUMN IF NOT EXISTS ""AttachmentData"" text;
            ALTER TABLE ""Capsules"" ADD COLUMN IF NOT EXISTS ""DeliverAt"" timestamp without time zone;
            ALTER TABLE ""Capsules"" ADD COLUMN IF NOT EXISTS ""SentAt"" timestamp without time zone;
        ");
    }
}

app.UseCors("nook");
app.UseResponseCompression();
app.UseAuthentication();
app.UseAuthorization();

// Serve Blazor WebAssembly static files
app.UseBlazorFrameworkFiles();
app.UseStaticFiles();

app.MapGet("/health", () => "My Virtual Nook API is running.");
app.MapControllers();
app.MapHub<BoothHub>("/boothhub");

// Fallback: any non-API route returns index.html (for Blazor client-side routing)
app.MapFallbackToFile("index.html");

app.Run();
