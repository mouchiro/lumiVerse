import pkg from "../package.json";
import tauri from "../src-tauri/tauri.conf.json";
import { DEFAULT_LIGHTS, lightsConfig, roomAmbience } from "../src/core/lights";
import { DEFAULT_LOOK } from "../src/core/defaults";
import { backdropColor, haloPalette } from "../src/core/color";
import { PALETTES } from "../src/core/defaults";
import { describe, expect, it } from "vitest";
import { contrast, ensureContrast, dominantColors } from "../src/core/color";
import { detectFormat, LyricError, parseClock, parseLyrics, formatClock, toJson, validate } from "../src/core/parsers";
import { candidates, lrclib, trackKey } from "../src/core/providers";
import { lineIndexAt, lyricTime, PlaybackClock, wordIndexAt } from "../src/core/sync";
import type { Playback } from "../src/core/types";

const play = (position: number, playing: boolean, sampledAt: number, title = "Song"): Playback => ({
  source: "s", sourceName: "S", playing, position, rate: 1, sampledAt,
  track: { title, artist: "A", album: "", duration: 200, artwork: null },
});

describe("timestamps", () => {
  it("converts clocks both ways", () => {
    expect(parseClock("01:02.50")).toBe(62.5);
    expect(parseClock("00:01:02,500")).toBe(62.5);
    expect(formatClock(62.5)).toBe("01:02.500");
    expect(() => parseClock("00:99.00")).toThrow(LyricError);
  });
});

describe("parsers", () => {
  it("reads LRC with repeated stamps, offset and word tags", () => {
    const l = parseLyrics("[ti:T]\n[offset:500]\n[00:01.00][00:09.00]hey there\n[00:04.00]<00:04.00>one <00:04.50>two\n[00:06.00]", "lrc");
    expect(l.title).toBe("T");
    expect(l.offset).toBe(-0.5);
    expect(l.lines.map((x) => x.start)).toEqual([1, 4, 9]);
    expect(l.lines[1].exactWords).toBe(true);
    expect(l.lines[1].words[1]).toMatchObject({ text: "two", start: 4.5 });
    expect(l.lines[1].end).toBe(6);
    expect(l.lines[0].exactWords).toBe(false);
  });
  it("reads YRC word timing", () => {
    const l = parseLyrics("[1000,900](1000,400,0)Hel(1400,100,0)lo (1500,400,0)you", "yrc");
    expect(l.lines[0].words.map((w) => w.text)).toEqual(["Hel", "lo", "you"]);
    expect(l.lines[0].end).toBe(1.9);
  });
  it("reads SRT and VTT", () => {
    const srt = parseLyrics("1\r\n00:00:01,000 --> 00:00:02,000\r\nhello\r\nworld\r\n", "srt");
    expect(srt.lines[0]).toMatchObject({ start: 1, end: 2, text: "hello world" });
    const vtt = parseLyrics("WEBVTT\n\n00:01.000 --> 00:03.000 align:start\n<i>a</i> <00:02.000>b", "vtt");
    expect(vtt.lines[0].words).toMatchObject([{ text: "a", start: 1 }, { text: "b", start: 2 }]);
  });
  it("round trips LumiVerse JSON and keeps word exactness", () => {
    const a = parseLyrics("[00:01.00]one two\n[00:03.00]<00:03.00>x <00:03.40>y", "lrc");
    const b = parseLyrics(toJson(a), "json");
    expect(b.lines.map((l) => [l.text, l.start, l.exactWords])).toEqual(a.lines.map((l) => [l.text, l.start, l.exactWords]));
  });
  it("rejects bad input with a precise reason", () => {
    const code = (fn: () => unknown) => { try { fn(); } catch (e) { return (e as LyricError).code; } };
    expect(code(() => detectFormat("a.txt"))).toBe("format");
    expect(code(() => parseLyrics("plain text", "lrc"))).toBe("invalid");
    expect(code(() => parseLyrics('{"lines":[{"start":-1,"text":"a"}]}', "json"))).toBe("timestamps");
    expect(code(() => parseLyrics("00:00:05,000 --> 00:00:01,000\nx", "srt"))).toBe("timestamps");
  });
  it("reports editing problems", () => {
    expect(validate([{ start: 2, end: 1, text: "", words: [], exactWords: false }]).map((p) => p.problem)).toEqual(["empty", "duration"]);
  });
});

describe("synchronization", () => {
  it("follows the player, freezes on pause and jumps on seek", () => {
    const c = new PlaybackClock();
    c.update(play(10, true, 0), 0);
    expect(c.position(2000)).toBeCloseTo(12);
    c.update(play(12, false, 2000), 2000);
    expect(c.position(60000)).toBeCloseTo(12);
    c.update(play(90, true, 60000), 60000);
    expect(c.position(60000)).toBeCloseTo(90);
  });
  it("absorbs small drift smoothly and ends on the reported time", () => {
    const c = new PlaybackClock();
    c.update(play(10, true, 0), 0);
    c.update(play(10.8, true, 1000), 1000);
    expect(c.position(1000)).toBeCloseTo(11);
    expect(c.position(3000)).toBeCloseTo(12.8);
  });
  it("holds position when the player disappears", () => {
    const c = new PlaybackClock();
    c.update(play(10, true, 0), 0);
    c.update(null, 1000);
    expect(c.position(9000)).toBeCloseTo(11);
  });
  it("finds the active line and word", () => {
    const l = parseLyrics("[00:01.00]<00:01.00>a <00:01.50>b\n[00:05.00]c", "lrc");
    expect(lineIndexAt(l.lines, 0.5)).toBe(-1);
    expect(lineIndexAt(l.lines, 7)).toBe(1);
    expect(wordIndexAt(l.lines[0], 1.6)).toBe(1);
    expect(lyricTime({ ...l, offset: 1 }, 10, 0.5)).toBe(8.5);
  });
});

describe("providers", () => {
  const track = { title: "Band - Tune (Official Video)", artist: "BandVEVO", album: "", duration: 180, artwork: null };
  it("normalizes video titles", () => {
    expect(candidates(track)[1]).toEqual({ artist: "Band", title: "Tune" });
    expect(trackKey({ title: "Tune (Official Audio)", artist: "Band - Topic" })).toBe("band|tune");
  });
  const reply = (rows: unknown) => (async () => new Response(JSON.stringify(rows))) as typeof fetch;
  const signal = new AbortController().signal;
  it("accepts only synced lyrics of the same duration", async () => {
    const row = (duration: number) => ({ duration, trackName: "Tune", artistName: "Band", syncedLyrics: "[00:01.00]hi" });
    expect(await lrclib(reply([row(230)])).search(track, signal)).toBeNull();
    expect((await lrclib(reply([row(181)])).search(track, signal))?.lines[0].text).toBe("hi");
  });
});

describe("colors", () => {
  it("raises contrast until readable", () => {
    expect(contrast(ensureContrast("#222222", "#000000"), "#000000")).toBeGreaterThanOrEqual(4.5);
  });
  it("extracts dominant colors", () => {
    const px = new Uint8ClampedArray([...Array(10).fill([250, 20, 20, 255]).flat(), 20, 20, 250, 255]);
    expect(dominantColors(px, 2)).toEqual(["#fa1414", "#1414fa"]);
  });
});

describe("word icons", () => {
  it("matches words in both languages and fills the gaps", async () => {
    const { iconFor, iconsForLine } = await import("../src/engine/wordIcons");
    expect(iconFor("Butterflies,")).toBe("butterfly");
    expect(iconFor("city")).toBe("city");
    expect(iconFor("l'amour")).toBe("heart");
    expect(iconFor("Étoiles")).toBe("star");
    expect(iconFor("the")).toBeNull();
    expect(iconsForLine(["and", "the", "of", "a"])).toEqual([null, null, "spark", null]);
    expect(iconsForLine(["city", "butterflies", "can", "fly"])).toEqual(["city", "butterfly", null, "bird"]);
  });
});

describe("solid background", () => {
  it("follows the palette highlight until a color is picked", () => {
    const [first, second] = PALETTES;
    const base = { backdrop: "#112233", backdropFollow: true, palette: first };
    expect(backdropColor(base)).not.toBe(backdropColor({ ...base, palette: second }));
    expect(backdropColor({ ...base, backdropFollow: false })).toBe("#112233");
    expect(backdropColor({ ...base, backdrop: null })).toBeNull();
  });
});

describe("halo colors", () => {
  it("follow the palette highlight until a color is picked", () => {
    const [first, second] = PALETTES;
    const base = { haloColors: ["#111111", "#222222", "#333333", "#444444"], haloFollow: true, palette: first };
    expect(haloPalette(base)).not.toEqual(haloPalette({ ...base, palette: second }));
    expect(haloPalette({ ...base, haloFollow: false })).toBe(base.haloColors);
  });
});

describe("room ambience", () => {
  it("gives peripherals the current palette unless the user picks their own colors", () => {
    const look = { ...DEFAULT_LOOK, halo: false, palette: { ...DEFAULT_LOOK.palette, highlight: "#ff0000" } };
    const all = [look.palette.primary, look.palette.secondary, look.palette.highlight];
    expect(lightsConfig(DEFAULT_LIGHTS, look, "Minimal").pc.colors).toEqual(all);
    expect(lightsConfig(DEFAULT_LIGHTS, { ...look, halo: true }, "Minimal").room.colors).toEqual(all);
    expect(lightsConfig({ ...DEFAULT_LIGHTS, pcFollow: false }, look, "Minimal").pc.colors).toEqual(DEFAULT_LIGHTS.colors);
  });

  it("takes its colors and movement from the current lyric style", () => {
    const calm = roomAmbience(DEFAULT_LOOK, "Minimal", "wave");
    expect(calm.effect).toBe("breath");
    expect(calm.colors[0]).toBe(DEFAULT_LOOK.palette.primary);
    expect(roomAmbience(DEFAULT_LOOK, "Dynamic", "wave").effect).toBe("chase");
    expect(roomAmbience(DEFAULT_LOOK, "Dynamic", "static").effect).toBe("static");
  });
});

// The updater compares the installed version with the release tag, taken from package.json.
it("keeps the version numbers in step", () => {
  expect(tauri.version).toBe(pkg.version);
});
