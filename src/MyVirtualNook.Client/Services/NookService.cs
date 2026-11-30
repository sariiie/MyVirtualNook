using System.Net.Http.Json;
using MyVirtualNook.Shared;

namespace MyVirtualNook.Client.Services;

/// <summary>
/// Persists nook items to the SQLite-backed API when signed in,
/// and falls back to browser localStorage when browsing as a guest.
/// </summary>
public class NookService(HttpClient http, AuthService auth, LocalStore store)
{
    const string MoodKey = "nook.moods";
    const string PlanKey = "nook.planner";
    const string DiaryLockKey = "nook.diary.lock";
    const string DiaryEntriesKey = "nook.diary.entries";
    const string CapsuleKey = "nook.capsules";
    const string PromptKey = "nook.prompts";

    public bool IsAccountSynced => auth.IsAuthenticated;

    // ---------- Moods ----------

    public async Task<List<MoodEntryDto>> GetMoodsAsync()
    {
        await auth.EnsureInitializedAsync();
        if (auth.IsAuthenticated)
            return await http.GetFromJsonAsync<List<MoodEntryDto>>("api/nook/moods") ?? [];
        return await store.GetAsync(MoodKey, new List<MoodEntryDto>());
    }

    public async Task<MoodEntryDto> AddMoodAsync(string color, string label, string note, string? mediaUrl = null, string? mediaType = null)
    {
        await auth.EnsureInitializedAsync();
        if (auth.IsAuthenticated)
        {
            var resp = await http.PostAsJsonAsync("api/nook/moods", new CreateMoodRequest(color, label, note, mediaUrl, mediaType));
            resp.EnsureSuccessStatusCode();
            return (await resp.Content.ReadFromJsonAsync<MoodEntryDto>())!;
        }

        var list = await store.GetAsync(MoodKey, new List<MoodEntryDto>());
        var item = new MoodEntryDto(Guid.NewGuid(), DateTime.Now, color, label, note.Trim(), mediaUrl, mediaType);
        list.Add(item);
        await store.SetAsync(MoodKey, list);
        return item;
    }

    public async Task DeleteMoodAsync(Guid id)
    {
        await auth.EnsureInitializedAsync();
        if (auth.IsAuthenticated)
        {
            (await http.DeleteAsync($"api/nook/moods/{id}")).EnsureSuccessStatusCode();
            return;
        }

        var list = await store.GetAsync(MoodKey, new List<MoodEntryDto>());
        list.RemoveAll(x => x.Id == id);
        await store.SetAsync(MoodKey, list);
    }

    // ---------- Planner ----------

    public async Task<List<PlanItemDto>> GetPlansAsync()
    {
        await auth.EnsureInitializedAsync();
        if (auth.IsAuthenticated)
            return await http.GetFromJsonAsync<List<PlanItemDto>>("api/nook/planner") ?? [];
        return await store.GetAsync(PlanKey, new List<PlanItemDto>());
    }

    public async Task<PlanItemDto> AddPlanAsync(DateOnly date, string title, string kind)
    {
        await auth.EnsureInitializedAsync();
        if (auth.IsAuthenticated)
        {
            var resp = await http.PostAsJsonAsync("api/nook/planner", new CreatePlanRequest(date, title, kind));
            resp.EnsureSuccessStatusCode();
            return (await resp.Content.ReadFromJsonAsync<PlanItemDto>())!;
        }

        var list = await store.GetAsync(PlanKey, new List<PlanItemDto>());
        var item = new PlanItemDto(Guid.NewGuid(), date, title.Trim(), kind, false);
        list.Add(item);
        await store.SetAsync(PlanKey, list);
        return item;
    }

    public async Task<PlanItemDto> TogglePlanAsync(PlanItemDto item)
    {
        await auth.EnsureInitializedAsync();
        var nextDone = !item.Done;
        if (auth.IsAuthenticated)
        {
            var resp = await http.PatchAsJsonAsync($"api/nook/planner/{item.Id}", new UpdatePlanRequest(nextDone));
            resp.EnsureSuccessStatusCode();
            return (await resp.Content.ReadFromJsonAsync<PlanItemDto>())!;
        }

        var list = await store.GetAsync(PlanKey, new List<PlanItemDto>());
        var idx = list.FindIndex(x => x.Id == item.Id);
        var updated = item with { Done = nextDone };
        if (idx >= 0)
        {
            list[idx] = updated;
            await store.SetAsync(PlanKey, list);
        }
        return updated;
    }

    public async Task DeletePlanAsync(Guid id)
    {
        await auth.EnsureInitializedAsync();
        if (auth.IsAuthenticated)
        {
            (await http.DeleteAsync($"api/nook/planner/{id}")).EnsureSuccessStatusCode();
            return;
        }

        var list = await store.GetAsync(PlanKey, new List<PlanItemDto>());
        list.RemoveAll(x => x.Id == id);
        await store.SetAsync(PlanKey, list);
    }

    // ---------- Diary ----------

    public async Task<DiaryLockDto?> GetDiaryLockAsync()
    {
        await auth.EnsureInitializedAsync();
        if (auth.IsAuthenticated)
        {
            var resp = await http.GetAsync("api/nook/diary/lock");
            if (resp.StatusCode == System.Net.HttpStatusCode.NoContent) return null;
            resp.EnsureSuccessStatusCode();
            var text = await resp.Content.ReadAsStringAsync();
            if (string.IsNullOrWhiteSpace(text) || text == "null") return null;
            return System.Text.Json.JsonSerializer.Deserialize<DiaryLockDto>(text, new System.Text.Json.JsonSerializerOptions(System.Text.Json.JsonSerializerDefaults.Web));
        }
        return await store.GetAsync<DiaryLockDto?>(DiaryLockKey, null);
    }

    public async Task SetDiaryLockAsync(string salt, string hash)
    {
        await auth.EnsureInitializedAsync();
        if (auth.IsAuthenticated)
        {
            (await http.PutAsJsonAsync("api/nook/diary/lock", new SetDiaryLockRequest(salt, hash))).EnsureSuccessStatusCode();
            return;
        }
        await store.SetAsync(DiaryLockKey, new DiaryLockDto(salt, hash));
    }

    public async Task ResetDiaryAsync()
    {
        await auth.EnsureInitializedAsync();
        if (auth.IsAuthenticated)
        {
            (await http.DeleteAsync("api/nook/diary/lock")).EnsureSuccessStatusCode();
            return;
        }
        await store.RemoveAsync(DiaryEntriesKey);
        await store.RemoveAsync(DiaryLockKey);
    }

    public async Task<List<DiaryEntryDto>> GetDiaryEntriesAsync()
    {
        await auth.EnsureInitializedAsync();
        if (auth.IsAuthenticated)
            return await http.GetFromJsonAsync<List<DiaryEntryDto>>("api/nook/diary") ?? [];
        return await store.GetAsync(DiaryEntriesKey, new List<DiaryEntryDto>());
    }

    public async Task<DiaryEntryDto> AddDiaryEntryAsync(string title, string body)
    {
        await auth.EnsureInitializedAsync();
        if (auth.IsAuthenticated)
        {
            var resp = await http.PostAsJsonAsync("api/nook/diary", new CreateDiaryRequest(title, body));
            resp.EnsureSuccessStatusCode();
            return (await resp.Content.ReadFromJsonAsync<DiaryEntryDto>())!;
        }

        var list = await store.GetAsync(DiaryEntriesKey, new List<DiaryEntryDto>());
        var item = new DiaryEntryDto(Guid.NewGuid(), DateTime.Now, title.Trim(), body.Trim());
        list.Add(item);
        await store.SetAsync(DiaryEntriesKey, list);
        return item;
    }

    public async Task DeleteDiaryEntryAsync(Guid id)
    {
        await auth.EnsureInitializedAsync();
        if (auth.IsAuthenticated)
        {
            (await http.DeleteAsync($"api/nook/diary/{id}")).EnsureSuccessStatusCode();
            return;
        }

        var list = await store.GetAsync(DiaryEntriesKey, new List<DiaryEntryDto>());
        list.RemoveAll(x => x.Id == id);
        await store.SetAsync(DiaryEntriesKey, list);
    }

    // ---------- Future Mail ----------

    public async Task<List<CapsuleDto>> GetCapsulesAsync()
    {
        await auth.EnsureInitializedAsync();
        if (auth.IsAuthenticated)
            return await http.GetFromJsonAsync<List<CapsuleDto>>("api/nook/mail") ?? [];
        return await store.GetAsync(CapsuleKey, new List<CapsuleDto>());
    }

    public async Task<CapsuleDto> AddCapsuleAsync(DateOnly deliverOn, string toEmail, string subject, string body, string? attachmentName = null, string? attachmentData = null, DateTime? deliverAt = null)
    {
        await auth.EnsureInitializedAsync();
        if (auth.IsAuthenticated)
        {
            var resp = await http.PostAsJsonAsync("api/nook/mail", new CreateCapsuleRequest(deliverOn, toEmail, subject, body, attachmentName, attachmentData, deliverAt));
            resp.EnsureSuccessStatusCode();
            return (await resp.Content.ReadFromJsonAsync<CapsuleDto>())!;
        }

        var list = await store.GetAsync(CapsuleKey, new List<CapsuleDto>());
        var item = new CapsuleDto(Guid.NewGuid(), DateTime.Now, deliverOn, toEmail.Trim(), subject.Trim(), body.Trim(), attachmentName, attachmentData, deliverAt);
        list.Add(item);
        await store.SetAsync(CapsuleKey, list);
        return item;
    }

    public async Task DeleteCapsuleAsync(Guid id)
    {
        await auth.EnsureInitializedAsync();
        if (auth.IsAuthenticated)
        {
            (await http.DeleteAsync($"api/nook/mail/{id}")).EnsureSuccessStatusCode();
            return;
        }

        var list = await store.GetAsync(CapsuleKey, new List<CapsuleDto>());
        list.RemoveAll(x => x.Id == id);
        await store.SetAsync(CapsuleKey, list);
    }

    public async Task SendStripEmailAsync(string toEmail, string? subject, string? message, string imageData, string? fileName = null)
    {
        var resp = await http.PostAsJsonAsync("api/nook/send-strip", new SendStripEmailRequest(toEmail, subject, message, imageData, fileName));
        if (!resp.IsSuccessStatusCode)
        {
            var err = await resp.Content.ReadFromJsonAsync<ApiErrorMessage>();
            throw new InvalidOperationException(err?.Message ?? $"Server returned {(int)resp.StatusCode}.");
        }
    }

    private record ApiErrorMessage(string? Message);

    // ---------- Prompts ----------

    public async Task<List<PromptEntryDto>> GetPromptsAsync()
    {
        await auth.EnsureInitializedAsync();
        if (auth.IsAuthenticated)
            return await http.GetFromJsonAsync<List<PromptEntryDto>>("api/nook/prompts") ?? [];
        return await store.GetAsync(PromptKey, new List<PromptEntryDto>());
    }

    public async Task<PromptEntryDto> AddPromptAsync(string kind, string prompt, string response)
    {
        await auth.EnsureInitializedAsync();
        if (auth.IsAuthenticated)
        {
            var resp = await http.PostAsJsonAsync("api/nook/prompts", new CreatePromptRequest(kind, prompt, response));
            resp.EnsureSuccessStatusCode();
            return (await resp.Content.ReadFromJsonAsync<PromptEntryDto>())!;
        }

        var list = await store.GetAsync(PromptKey, new List<PromptEntryDto>());
        var item = new PromptEntryDto(Guid.NewGuid(), DateTime.Now, kind, prompt, response.Trim());
        list.Add(item);
        await store.SetAsync(PromptKey, list);
        return item;
    }

    public async Task DeletePromptAsync(Guid id)
    {
        await auth.EnsureInitializedAsync();
        if (auth.IsAuthenticated)
        {
            (await http.DeleteAsync($"api/nook/prompts/{id}")).EnsureSuccessStatusCode();
            return;
        }

        var list = await store.GetAsync(PromptKey, new List<PromptEntryDto>());
        list.RemoveAll(x => x.Id == id);
        await store.SetAsync(PromptKey, list);
    }
}
