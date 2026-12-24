import { beforeEach, describe, expect, it, vi } from "vitest";

const mem = new Map<string, string>();
vi.stubGlobal("localStorage", {
  getItem: (k: string) => mem.get(k) ?? null,
  setItem: (k: string, v: string) => mem.set(k, v),
});
vi.stubGlobal("navigator", { language: "en-US", userAgent: "Windows" });
vi.stubGlobal("screen", { width: 1920, height: 1080 });
vi.stubGlobal("devicePixelRatio", 1);

const { useStore, validate, DEFAULT_SETTINGS, PALETTE_LIMIT } = await import("../src/state/store");
const { nextStyle } = await import("../src/state/looks");
const { STYLES } = await import("../src/engine/styles");
const s = () => useStore.getState();
const settle = () => new Promise((r) => setTimeout(r, 300));

beforeEach(async () => { mem.clear(); await s().load(); });

describe("styles", () => {
  it("ships 33 distinct implementations", () => {
    expect(STYLES).toHaveLength(33);
    expect(STYLES.every(Boolean)).toBe(true);
    expect(new Set(STYLES.map((x) => x.id)).size).toBe(33);
    expect(new Set(STYLES.map((x) => x.draw)).size).toBeGreaterThanOrEqual(28);
  });
  it("switches in order and at random within favorites", () => {
    expect(nextStyle("mosaic", 1, [], { mode: "sequential", favoritesOnly: false })).toBe("warp");
    expect(nextStyle("mosaic", -1, [], { mode: "sequential", favoritesOnly: false })).toBe("starfield");
    expect(nextStyle("echo", 1, ["echo", "iris"], { mode: "random", favoritesOnly: true })).toBe("iris");
  });
});

describe("palettes", () => {
  it("persists, renames, deletes and enforces the limit", async () => {
    const base = s().palettes[0];
    for (let i = 0; i < PALETTE_LIMIT; i++) expect(await s().savePalette({ ...base, id: `p${i}`, name: `P${i}` })).toBe(true);
    expect(await s().savePalette({ ...base, id: "extra" })).toBe(false);
    await s().savePalette({ ...base, id: "p0", name: "Renamed" });
    await s().deletePalette("p1");
    await s().load();
    const custom = s().palettes.filter((p) => !p.builtin);
    expect(custom).toHaveLength(PALETTE_LIMIT - 1);
    expect(custom.find((p) => p.id === "p0")?.name).toBe("Renamed");
  });
});

describe("presets and settings", () => {
  it("survive a restart and stay deleted", async () => {
    const look = { ...s().settings.look, styleId: "iris" };
    await s().savePreset({ id: "mine", name: "Mine", styleId: "iris", paletteId: "violet", look });
    await s().deletePreset("default-calm");
    s().set({ lang: "fr" });
    await settle();
    await s().load();
    expect(s().settings.lang).toBe("fr");
    expect(s().presets.map((p) => p.id)).toContain("mine");
    expect(s().presets.map((p) => p.id)).not.toContain("default-calm");
    s().applyPreset("mine");
    expect(s().settings.look.styleId).toBe("iris");
  });
  it("repairs damaged values without losing the rest", () => {
    const out = validate(DEFAULT_SETTINGS, { lang: "fr", performance: { fps: "fast" }, look: null });
    expect(out.lang).toBe("fr");
    expect(out.performance.fps).toBe(60);
    expect(out.look.styleId).toBe("glide");
  });
  it("round trips a backup", async () => {
    await s().toggleFavorite("echo");
    await s().saveLyrics({ synced: true, offset: 0, lines: [{ start: 1, end: 2, text: "a", words: [], exactWords: false }] }, { title: "T", artist: "A", duration: 3, format: "lrc", source: "import" });
    const data = await s().backup();
    mem.clear();
    await s().load();
    expect(s().library).toHaveLength(0);
    await s().restore(data);
    expect(s().favorites).toEqual(["echo"]);
    expect(s().library[0].title).toBe("T");
  });
});

describe("click to sync", () => {
  it("shows the clicked line at the current playback position", async () => {
    const { alignLine, totalOffset } = await import("../src/state/controller");
    const { lyricTime } = await import("../src/core/sync");
    const { sample } = await import("../src/core/sample");
    const lyrics = sample("medium", true);
    const track = { title: "T", artist: "A", album: "", duration: 100 };
    useStore.setState({ lyrics, playback: { track } as never });
    alignLine(lyrics.lines[2].start);
    expect(lyricTime(lyrics, 0, totalOffset())).toBeCloseTo(lyrics.lines[2].start, 1);
  });
});
