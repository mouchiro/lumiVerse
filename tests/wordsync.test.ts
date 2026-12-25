import { describe, expect, it } from "vitest";
import { parseLyricsfile, parseTtml } from "../src/core/parsers";
import { betterLyrics, lrclib, searchAll } from "../src/core/providers";

const file = `version: "1.0"
lines:
  - text: Hello big world
    start_ms: 1000
    end_ms: 4000
    words:
      - { text: "Hello ", start_ms: 1000 }
      - { text: "big ", start_ms: 2500, end_ms: 2700 }
      - { text: "world", start_ms: 3100 }
`;
const ttml = `<?xml version="1.0"?><tt><body><div><p begin="0:01.000" end="4.5"><span begin="1.0" end="1.4">Hel</span><span begin="1.4" end="1.9">lo</span> <span begin="2.0" end="2.6">it&apos;s</span><span ttm:role="x-bg"><span begin="2.1" end="2.2">(oh)</span></span> <span begin="3.0" end="3.4">me</span></p></div></body></tt>`;

const track = { title: "Song", artist: "Band", album: "", duration: 180, artwork: null };
const signal = new AbortController().signal;
const reply = (body: unknown, status = 200) => (async () => new Response(JSON.stringify(body), { status })) as typeof fetch;
const row = (extra: object) => ({ duration: 180, trackName: "Song", artistName: "Band", syncedLyrics: "[00:01.00]hi", ...extra });

describe("word timing", () => {
  it("reads Lyricsfile word times", () => {
    const [line] = parseLyricsfile(file).lines;
    expect(line.exactWords).toBe(true);
    expect(line.words.map((w) => [w.text, w.start, w.end])).toEqual([["Hello", 1, 2.5], ["big", 2.5, 2.7], ["world", 3.1, 4]]);
  });

  it("reads TTML, joining syllables and leaving out backing vocals", () => {
    const [line] = parseTtml(ttml).lines;
    expect(line.words.map((w) => [w.text, w.start, w.end])).toEqual([["Hello", 1, 1.9], ["it's", 2, 2.6], ["me", 3, 3.4]]);
    expect(line.text).toBe("Hello it's me");
  });

  it("prefers the word-synced record over a line-only one", async () => {
    const found = await lrclib(reply([row({}), row({ duration: 181, hasWordSync: true, lyricsfile: file })])).search(track, signal);
    expect(found!.lines[0].exactWords).toBe(true);
  });

  it("asks the second source when the first has line timing only, and keeps lines if it has nothing", async () => {
    const lines = lrclib(reply([row({})]));
    expect((await searchAll([lines, betterLyrics(reply({ ttml }))], track, signal))!.source).toBe("betterlyrics");
    expect((await searchAll([lines, betterLyrics(reply({}, 401))], track, signal))!.source).toBe("lrclib");
  });
});
