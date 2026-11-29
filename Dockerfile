# ── Build stage ─────────────────────────────────────────────────────────────
FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src

# Copy solution and all project files first (better layer caching)
COPY MyVirtualNook.slnx ./
COPY src/MyVirtualNook.Shared/MyVirtualNook.Shared.csproj  src/MyVirtualNook.Shared/
COPY src/MyVirtualNook.Api/MyVirtualNook.Api.csproj         src/MyVirtualNook.Api/
COPY src/MyVirtualNook.Client/MyVirtualNook.Client.csproj   src/MyVirtualNook.Client/

# Restore NuGet packages
RUN dotnet restore src/MyVirtualNook.Api/MyVirtualNook.Api.csproj

# Copy everything else and publish the API
# Publishing the API also builds + bundles the Blazor WASM client
COPY . .
RUN dotnet publish src/MyVirtualNook.Api/MyVirtualNook.Api.csproj \
    -c Release \
    -o /app/publish \
    --no-restore

# ── Runtime stage ────────────────────────────────────────────────────────────
FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS runtime
WORKDIR /app

COPY --from=build /app/publish .

# Railway sets the PORT env variable; ASP.NET Core reads ASPNETCORE_URLS
ENV ASPNETCORE_URLS=http://0.0.0.0:${PORT:-8080}

EXPOSE 8080

ENTRYPOINT ["dotnet", "MyVirtualNook.Api.dll"]
