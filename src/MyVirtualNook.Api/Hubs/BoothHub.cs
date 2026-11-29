using System.Collections.Concurrent;
using Microsoft.AspNetCore.SignalR;

namespace MyVirtualNook.Api.Hubs;

public record JoinResult(bool Ok, int Slot, int Peers, string? Error);

/// <summary>
/// Pairs two people in a booth room and relays WebRTC signals, background choices
/// and the "start the countdown" button between them. The video itself never goes through here.
/// </summary>
public class BoothHub : Hub
{
    sealed class Room
    {
        // Slot 0 stands on the left of the photo, slot 1 on the right.
        public readonly string?[] Slots = new string?[2];
        public int Count => Slots.Count(s => s is not null);
    }

    static readonly ConcurrentDictionary<string, Room> Rooms = new();
    const string RoomKey = "room";

    string? CurrentRoom => Context.Items.TryGetValue(RoomKey, out var v) ? v as string : null;

    public async Task<JoinResult> Join(string room)
    {
        room = Normalize(room);
        if (room.Length < 4 || room.Length > 8)
            return new(false, 0, 0, "That booth code doesn't look right.");
        if (CurrentRoom is not null)
            return new(false, 0, 0, "You're already in a booth.");

        var r = Rooms.GetOrAdd(room, _ => new Room());
        int slot, peers;
        lock (r)
        {
            slot = Array.FindIndex(r.Slots, s => s is null);
            if (slot < 0) return new(false, 0, r.Count, "This booth is full.");
            r.Slots[slot] = Context.ConnectionId;
            peers = r.Count;
        }

        Context.Items[RoomKey] = room;
        await Groups.AddToGroupAsync(Context.ConnectionId, room);
        await Clients.OthersInGroup(room).SendAsync("PeerJoined");
        return new(true, slot, peers, null);
    }

    public Task Leave() => RemoveFromRoom();

    public override async Task OnDisconnectedAsync(Exception? exception)
    {
        await RemoveFromRoom();
        await base.OnDisconnectedAsync(exception);
    }

    // WebRTC offer / answer / ICE candidates, passed to the other person as-is.
    public Task Signal(string json)
    {
        if (CurrentRoom is not { } room || json.Length > 20_000) return Task.CompletedTask;
        return Clients.OthersInGroup(room).SendAsync("Signal", json);
    }

    public Task SetBackground(string id)
    {
        if (CurrentRoom is not { } room || id.Length is 0 or > 32 || !id.All(c => char.IsLetterOrDigit(c) || c == '-'))
            return Task.CompletedTask;
        return Clients.Group(room).SendAsync("Background", id);
    }

    public Task SetFilter(string id)
    {
        if (CurrentRoom is not { } room || id.Length is 0 or > 32 || !id.All(c => char.IsLetterOrDigit(c) || c == '-'))
            return Task.CompletedTask;
        return Clients.Group(room).SendAsync("Filter", id);
    }

    // Tell the other person whether this person is flipped left-to-right in the photo.
    public Task SetMirror(bool on) =>
        CurrentRoom is { } room ? Clients.OthersInGroup(room).SendAsync("Mirror", on) : Task.CompletedTask;

    // Stickers placed on the photo, as a small JSON list. Passed on to the other person as-is.
    public Task SetStickers(string json)
    {
        if (CurrentRoom is not { } room || json.Length > 12_000) return Task.CompletedTask;
        return Clients.OthersInGroup(room).SendAsync("Stickers", json);
    }

    public Task RequestStart() =>
        CurrentRoom is { } room ? Clients.Group(room).SendAsync("SessionStart") : Task.CompletedTask;

    async Task RemoveFromRoom()
    {
        if (CurrentRoom is not { } room) return;
        Context.Items.Remove(RoomKey);

        if (Rooms.TryGetValue(room, out var r))
        {
            bool empty;
            lock (r)
            {
                var i = Array.IndexOf(r.Slots, Context.ConnectionId);
                if (i >= 0) r.Slots[i] = null;
                empty = r.Count == 0;
            }
            if (empty) Rooms.TryRemove(new KeyValuePair<string, Room>(room, r));
        }

        await Groups.RemoveFromGroupAsync(Context.ConnectionId, room);
        await Clients.Group(room).SendAsync("PeerLeft");
    }

    static string Normalize(string? s) =>
        new string((s ?? "").Where(char.IsLetterOrDigit).ToArray()).ToUpperInvariant();
}
