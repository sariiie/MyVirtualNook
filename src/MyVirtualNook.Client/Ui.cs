namespace MyVirtualNook.Client;

/// <summary>Class strings reused across pages so buttons and inputs look the same everywhere.</summary>
public static class Ui
{
    public const string Primary = "rounded-full bg-blush px-6 py-3 text-lg font-semibold shadow-md shadow-blush/60 transition hover:brightness-95 active:translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-50";
    public const string Secondary = "rounded-full bg-sky px-4 py-2 font-medium transition hover:brightness-95";
    public const string Ghost = "rounded-full px-3 py-1 text-sm underline hover:bg-white/60";
    public const string Input = "w-full rounded-xl border-2 border-lilac bg-white px-3 py-2 focus:border-plum focus:outline-none";
    public const string Heading = "font-hand text-5xl leading-none sm:text-6xl xl:text-7xl";

    // Blazor leaves out a false bool attribute, but aria-* attributes need the words "true" / "false".
    public static string B(bool value) => value ? "true" : "false";
}
