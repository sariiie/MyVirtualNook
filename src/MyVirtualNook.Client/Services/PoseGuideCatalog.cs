namespace MyVirtualNook.Client.Services;

public static class PoseGuideCatalog
{
    public record PoseStep(string Title, string Hint, string Svg);
    public record PosePack(string Id, string Name, PoseStep[] Poses, string? ImageUrl = null);

    public static readonly PosePack[] Packs =
    [
        new("off", "Off", []),

        new("monkey-solo", "Monkey Solo", [
            new("Peace Smile", "Big grin + peace sign!", ""),
            new("Winky Chin", "Wink one eye + finger on chin!", ""),
            new("Deep Think", "Look up to the side, finger on lip!", ""),
            new("Finger Heart", "Huge toothy grin + finger heart!", ""),
        ], "images/poses/monkey-solo.jpg"),

        new("monkey-duo", "Monkey Duo", [
            new("Big Heart", "Make a heart over your heads together!", ""),
            new("Shaka Smiles", "Hang-loose hands + big laughs!", ""),
            new("Cheek Tilt", "Rest cheeks on hands & tilt heads!", ""),
            new("Hype Cheer", "Arms up & cheer at the camera!", ""),
        ], "images/poses/monkey-duo.jpg"),

        new("kawaii-duo", "Kawaii Besties", [
            new("Hold Heart", "Hold a cute heart together in the middle!", ""),
            new("Cheek Squish", "Squish your cheeks together happily!", ""),
            new("Cheek Poke", "Poke your bestie's cheek playfully!", ""),
            new("Thumbs Up", "Double thumbs up side by side!", ""),
        ], "images/poses/kawaii-duo.jpg"),

        new("cute", "Classic Cute", [
            new("Peace Signs", "Double peace signs near your cheeks!",
                """<svg viewBox="0 0 64 64" fill="none" class="h-11 w-11"><circle cx="32" cy="24" r="11" fill="#FFE5EC" stroke="#4A3B5C" stroke-width="2.5"/><path d="M18 52c0-8 6-13 14-13s14 5 14 13" fill="#FFD1DC" stroke="#4A3B5C" stroke-width="2.5" stroke-linecap="round"/><path d="M14 28l-3-11M14 28l4-10M50 28l3-11M50 28l-4-10" stroke="#FF6F9F" stroke-width="3" stroke-linecap="round"/><circle cx="28" cy="23" r="1.6" fill="#4A3B5C"/><circle cx="36" cy="23" r="1.6" fill="#4A3B5C"/><path d="M29 28c2 2 4 2 6 0" stroke="#4A3B5C" stroke-width="2" stroke-linecap="round"/></svg>"""),
            new("Big Heart", "Make a big heart with your hands or arms!",
                """<svg viewBox="0 0 64 64" fill="none" class="h-11 w-11"><path d="M32 52C14 39 10 26 18 18c5-5 11-3 14 2 3-5 9-7 14-2 8 8 4 21-14 34Z" fill="#FF8FAB" stroke="#4A3B5C" stroke-width="2.5" stroke-linejoin="round"/><circle cx="25" cy="26" r="2" fill="#FFF"/><circle cx="39" cy="26" r="2" fill="#FFF"/></svg>"""),
            new("Cheek Poke", "Poke your cheeks or do a cute pout!",
                """<svg viewBox="0 0 64 64" fill="none" class="h-11 w-11"><circle cx="32" cy="28" r="14" fill="#FFE5EC" stroke="#4A3B5C" stroke-width="2.5"/><circle cx="23" cy="31" r="3.5" fill="#FF8FAB" opacity=".7"/><circle cx="41" cy="31" r="3.5" fill="#FF8FAB" opacity=".7"/><circle cx="27" cy="25" r="1.8" fill="#4A3B5C"/><circle cx="37" cy="25" r="1.8" fill="#4A3B5C"/><path d="M12 31h8M44 31h8" stroke="#7A5C9E" stroke-width="3" stroke-linecap="round"/><circle cx="32" cy="33" r="2" fill="#4A3B5C"/></svg>"""),
            new("Silly Grin", "Wink, tongue out, or biggest goofy smile!",
                """<svg viewBox="0 0 64 64" fill="none" class="h-11 w-11"><circle cx="32" cy="30" r="16" fill="#FFF1B5" stroke="#4A3B5C" stroke-width="2.5"/><path d="M22 26l5 3-5 3" stroke="#4A3B5C" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="40" cy="28" r="2.2" fill="#4A3B5C"/><path d="M24 36c3 5 13 5 16 0" stroke="#4A3B5C" stroke-width="2.4" stroke-linecap="round"/><path d="M31 40c0 4 5 4 5 0" fill="#FF8FAB" stroke="#4A3B5C" stroke-width="1.8"/></svg>"""),
        ]),

        new("duo", "Bestie & Duo", [
            new("Finger Hearts", "Pop finger hearts toward the camera!",
                """<svg viewBox="0 0 64 64" fill="none" class="h-11 w-11"><circle cx="22" cy="26" r="9" fill="#FFE5EC" stroke="#4A3B5C" stroke-width="2.3"/><circle cx="42" cy="26" r="9" fill="#E0F2FE" stroke="#4A3B5C" stroke-width="2.3"/><path d="M12 52c0-7 4-11 10-11s10 4 10 11M32 52c0-7 4-11 10-11s10 4 10 11" stroke="#4A3B5C" stroke-width="2.3" stroke-linecap="round"/><path d="M32 14c-3-4-8-2-6 3l6 6 6-6c2-5-3-7-6-3Z" fill="#FF6F9F" stroke="#4A3B5C" stroke-width="1.8"/></svg>"""),
            new("Half-Heart", "Each person makes one half in the middle!",
                """<svg viewBox="0 0 64 64" fill="none" class="h-11 w-11"><path d="M31 48C17 37 13 26 19 19c4-4 9-3 12 1v28Z" fill="#FF8FAB" stroke="#4A3B5C" stroke-width="2.3" stroke-linejoin="round"/><path d="M33 48c14-11 18-22 12-29-4-4-9-3-12 1v28Z" fill="#BDE0FE" stroke="#4A3B5C" stroke-width="2.3" stroke-linejoin="round"/></svg>"""),
            new("Secret Whisper", "Lean toward the center like sharing tea!",
                """<svg viewBox="0 0 64 64" fill="none" class="h-11 w-11"><circle cx="21" cy="28" r="9" fill="#FFE5EC" stroke="#4A3B5C" stroke-width="2.3"/><circle cx="43" cy="28" r="9" fill="#CDEAC0" stroke="#4A3B5C" stroke-width="2.3"/><path d="M28 24l8-4v10l-8-4Z" fill="#FFF1B5" stroke="#4A3B5C" stroke-width="1.8" stroke-linejoin="round"/><path d="M14 52c1-7 4-11 9-11M50 52c-1-7-4-11-9-11" stroke="#4A3B5C" stroke-width="2.3" stroke-linecap="round"/></svg>"""),
            new("Hype Squad", "Hands up and celebrate for the last shot!",
                """<svg viewBox="0 0 64 64" fill="none" class="h-11 w-11"><circle cx="22" cy="30" r="8" fill="#FFE5EC" stroke="#4A3B5C" stroke-width="2.3"/><circle cx="42" cy="30" r="8" fill="#E0BBE4" stroke="#4A3B5C" stroke-width="2.3"/><path d="M12 20l5 12M52 20l-5 12" stroke="#FF8FAB" stroke-width="3" stroke-linecap="round"/><path d="M32 10l2 5 5 1-4 3 1 5-4-3-4 3 1-5-4-3 5-1 2-5Z" fill="#FFE066" stroke="#4A3B5C" stroke-width="1.6"/></svg>"""),
        ]),

        new("y2k", "Y2K Idol", [
            new("Cool Chin", "Hand under your chin, main-character gaze!",
                """<svg viewBox="0 0 64 64" fill="none" class="h-11 w-11"><circle cx="32" cy="26" r="13" fill="#E0BBE4" stroke="#4A3B5C" stroke-width="2.5"/><path d="M22 44l10-6 10 6" stroke="#4A3B5C" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><rect x="21" y="21" width="9" height="6" rx="2" fill="#4A3B5C"/><rect x="34" y="21" width="9" height="6" rx="2" fill="#4A3B5C"/><path d="M30 24h4" stroke="#4A3B5C" stroke-width="2"/></svg>"""),
            new("Flower Frame", "Cup your face with both hands like a flower!",
                """<svg viewBox="0 0 64 64" fill="none" class="h-11 w-11"><circle cx="32" cy="30" r="12" fill="#FFE5EC" stroke="#4A3B5C" stroke-width="2.4"/><circle cx="17" cy="30" r="5" fill="#FFB3D1" stroke="#4A3B5C" stroke-width="1.8"/><circle cx="47" cy="30" r="5" fill="#FFB3D1" stroke="#4A3B5C" stroke-width="1.8"/><circle cx="24" cy="17" r="5" fill="#FFB3D1" stroke="#4A3B5C" stroke-width="1.8"/><circle cx="40" cy="17" r="5" fill="#FFB3D1" stroke="#4A3B5C" stroke-width="1.8"/><circle cx="28" cy="29" r="1.6" fill="#4A3B5C"/><circle cx="36" cy="29" r="1.6" fill="#4A3B5C"/><path d="M29 34c2 2 4 2 6 0" stroke="#4A3B5C" stroke-width="2" stroke-linecap="round"/></svg>"""),
            new("Starry Wink", "Wink one eye + peace sign right by it!",
                """<svg viewBox="0 0 64 64" fill="none" class="h-11 w-11"><circle cx="32" cy="30" r="14" fill="#BDE0FE" stroke="#4A3B5C" stroke-width="2.5"/><path d="M23 27l5 2-5 2" stroke="#4A3B5C" stroke-width="2.2" stroke-linecap="round"/><circle cx="38" cy="29" r="2" fill="#4A3B5C"/><path d="M46 14l2 5 5 2-5 2-2 5-2-5-5-2 5-2 2-5Z" fill="#FFE066" stroke="#4A3B5C" stroke-width="1.6"/></svg>"""),
            new("Royal Crown", "Make a crown above your head with your hands!",
                """<svg viewBox="0 0 64 64" fill="none" class="h-11 w-11"><path d="M16 30l4-14 12 8 12-8 4 14H16Z" fill="#FFE066" stroke="#4A3B5C" stroke-width="2.4" stroke-linejoin="round"/><circle cx="32" cy="44" r="10" fill="#FFE5EC" stroke="#4A3B5C" stroke-width="2.4"/><circle cx="29" cy="43" r="1.5" fill="#4A3B5C"/><circle cx="35" cy="43" r="1.5" fill="#4A3B5C"/></svg>"""),
        ]),
    ];

    public static PosePack GetPack(string id) =>
        Packs.FirstOrDefault(p => p.Id == id) ?? Packs[0];
}
