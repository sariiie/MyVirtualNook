# 🌸 My Virtual Nook

> *little moments, kept in one place.*

A cozy personal web app to capture memories, track moods, write to your future self, and share fun photobooth moments — all in one soft, pastel-filled space.

🔗 **Live:** [myvirtualnook.netlify.app](https://myvirtualnook.netlify.app)

---

## ✨ Features

| Feature | Description |
|---------|-------------|
| 📸 **Photobooth** | Solo photo booth with virtual backgrounds, filters, stickers & photo strip download (PNG/JPG) |
| 👯 **Booth for Two** | Real-time WebRTC video call with live background removal, shared stickers & downloadable/shareable photo strip |
| 😊 **Mood Tracker** | Log and visualize your daily moods over time |
| 📅 **Planner** | Organize your tasks and plans by day |
| 📔 **Diary** | Private journal with optional lock |
| ✉️ **Future Mail** | Write time-capsule letters to your future self — choose 1, 5, or 10 years, or a custom date. Supports PDF/image attachments. Guest mode available (5MB localStorage limit) |
| 💡 **Daily Prompts** | Rotating journaling prompts for inspiration |
| 🔐 **Auth** | Register, login, forgot password with 6-digit email code reset (15-min expiry) |

---

## 🛠 Tech Stack

| Layer | Technology |
|-------|------------|
| **Frontend** | Blazor WebAssembly (.NET 10), Tailwind CSS, Fredoka font |
| **Backend** | ASP.NET Core API (.NET 10) |
| **Database** | PostgreSQL via Supabase |
| **Real-time** | SignalR (Booth for Two signaling), WebRTC (peer video) |
| **Background removal** | MediaPipe Selfie Segmentation (browser-side) |
| **Email** | Google Apps Script webhook (relays via Gmail) |
| **API hosting** | [Railway](https://railway.app) (`vivacious-inspiration`) |
| **Client hosting** | [Netlify](https://netlify.com) — deployed via GitHub Actions |
| **CI/CD** | GitHub Actions (`.github/workflows/deploy-netlify.yml`) |
| **TURN relay** | ExpressTURN (1 TB/month) + Metered (500 MB/month fallback) |

---

## 🚀 Running Locally

### Prerequisites

- [.NET 10 SDK](https://dotnet.microsoft.com/download/dotnet/10.0)
- A PostgreSQL database (or a free [Supabase](https://supabase.com) project)
- **For email:** A deployed [Google Apps Script](#email-setup) web app — *or* a Gmail account with an [App Password](https://myaccount.google.com/apppasswords)

---

### 1. Clone the repo

```bash
git clone https://github.com/sariiie/MyVirtualNook.git
cd MyVirtualNook
```

### 2. Configure environment variables for the API

Create `src/MyVirtualNook.Api/appsettings.Development.json` (git-ignored):

```json
{
  "ConnectionStrings": {
    "DefaultConnection": "Host=...;Database=...;Username=...;Password=..."
  },
  "Smtp": {
    "WebhookUrl": "https://script.google.com/macros/s/YOUR_SCRIPT_ID/exec"
  }
}
```

> **Alternative to `WebhookUrl`:** Set `Smtp__Username` (Gmail address) and `Smtp__Password` (16-character App Password) instead — but `WebhookUrl` is recommended since standard SMTP ports may be blocked on some hosts.

---

### 3. Run the API

```bash
cd src/MyVirtualNook.Api
dotnet run
```

The API starts at **`http://localhost:5279`** (or `https://localhost:7283`).

---

### 4. Open the app

The API also serves the Blazor client. Open **[http://localhost:5279](http://localhost:5279)** in your browser — that's it!

---

### 4b. Run the client separately (optional)

If you want to run the Blazor client on its own dev server:

1. Edit `src/MyVirtualNook.Client/wwwroot/appsettings.json`:
   ```json
   { "ApiBaseUrl": "http://localhost:5279" }
   ```
2. In a second terminal:
   ```bash
   cd src/MyVirtualNook.Client
   dotnet run
   ```

---

## 📧 Email Setup (Google Apps Script)

Railway's free tier blocks outbound SMTP ports, so email is sent through a Google Apps Script relay:

1. Go to [script.google.com](https://script.google.com) → **New project**
2. Paste a script that calls `GmailApp.sendEmail(...)` using `e.postData.contents`
3. Deploy as a **Web App** → Execute as **Me**, access **Anyone**
4. Copy the web app URL into `Smtp__WebhookUrl`

---

## ☁️ Deployment

| Service | Role | Notes |
|---------|------|-------|
| **Railway** | Hosts the ASP.NET Core API | Auto-deploys from `main`. Env vars set in Railway dashboard. |
| **Netlify** | Hosts the Blazor WASM client | Deployed by GitHub Actions (`deploy-netlify.yml`), not Netlify's built-in CI |
| **Supabase** | PostgreSQL database | Connection string stored in Railway env var |

> **Note:** The Netlify site is deployed exclusively via GitHub Actions. Netlify's built-in repository integration is intentionally **not connected** — do not link the repo inside the Netlify dashboard.

---

## 📁 Project Structure

```
MyVirtualNook/
├── src/
│   ├── MyVirtualNook.Api/        # ASP.NET Core backend
│   ├── MyVirtualNook.Client/     # Blazor WebAssembly frontend
│   └── MyVirtualNook.Shared/     # Shared models & DTOs
├── .github/
│   └── workflows/
│       └── deploy-netlify.yml    # CI/CD → Netlify
├── Dockerfile
├── railway.toml
└── README.md
```

---

Made with 🌸 by [sariiie](https://github.com/sariiie)
