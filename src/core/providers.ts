import { parseLrc, parseLyricsfile, parseTtml } from "./parsers";
import type { Lyrics, Track } from "./types";

export interface LyricsProvider {
  id: string;
  name: string;
  search(track: Track, signal: AbortSignal): Promise<Lyrics | null>;
}

type Fetch = typeof fetch;

export function cleanTitle(title: string): string {
  return title
    .replace(/\s*[([][^)\]]*(official|video|audio|lyrics?|visuali[sz]er|remaster|hd|4k|clip)[^)\]]*[)\]]/gi, "")
    .replace(/\s+-\s+(remaster(ed)?( \d{4})?|single version|radio edit)$/i, "")
    .trim();
}

export function cleanArtist(artist: string): string {
  return artist.replace(/\s+-\s+Topic$/i, "").replace(/VEVO$/i, "").trim();
}

/** YouTube titles are usually "Artist - Song" with the channel as artist. */
export function candidates(track: Track): { title: string; artist: string }[] {
  const title = cleanTitle(track.title);
  const artist = cleanArtist(track.artist);
  const out = [{ title, artist }];
  const split = title.split(/\s+[-–]\s+/);
  if (split.length === 2) out.push({ artist: split[0], title: split[1] });
  return out;
}

interface LrcLibRecord {
  duration: number;
  syncedLyrics: string | null;
  lyricsfile?: string | null;
  hasWordSync?: boolean;
  trackName: string;
  artistName: string;
}

const norm = (s: string) => s.normalize("NFD").replace(/[^\p{L}\p{N}]/gu, "").toLowerCase();
const alike = (a: string, b: string) => norm(a).includes(norm(b)) || norm(b).includes(norm(a));

export const hasWordTiming = (l: Lyrics) => l.lines.some((line) => line.exactWords);

const tagged = (lyrics: Lyrics, track: Track): Lyrics => ({ ...lyrics, title: track.title, artist: track.artist, duration: track.duration });

function wordSynced(r: LrcLibRecord): Lyrics | null {
  if (!r.lyricsfile || r.hasWordSync === false) return null;
  try {
    const lyrics = parseLyricsfile(r.lyricsfile);
    return hasWordTiming(lyrics) ? lyrics : null;
  } catch {
    return null;
  }
}

export function lrclib(fetcher: Fetch = (...a) => fetch(...a)): LyricsProvider {
  const base = "https://lrclib.net/api";
  return {
    id: "lrclib",
    name: "LRCLIB",
    async search(track, signal) {
      let fallback: Lyrics | null = null;
      for (const c of candidates(track)) {
        // The free-text search can return word-synced records that the field search misses.
        const queries: Record<string, string>[] = [{ track_name: c.title, artist_name: c.artist }, { q: `${c.artist} ${c.title}` }];
        for (const query of queries) {
          const res = await fetcher(`${base}/search?${new URLSearchParams(query)}`, { signal });
          if (!res.ok) throw new Error(`LRCLIB ${res.status}`);
          // A different duration means a different edit, whose timestamps would be wrong.
          const gap = (r: LrcLibRecord) => (track.duration ? Math.abs(r.duration - track.duration) : 0);
          const fits = ((await res.json()) as LrcLibRecord[])
            .filter((r) => alike(r.trackName, c.title) && (!("q" in query) || !c.artist || alike(r.artistName, c.artist)))
            .filter((r) => gap(r) <= 4)
            .sort((a, b) => gap(a) - gap(b));
          for (const r of fits) {
            const lyrics = gap(r) <= 2 ? wordSynced(r) : null;
            if (lyrics) return tagged(lyrics, track);
          }
          const line = fits.find((r) => r.syncedLyrics);
          if (line && !fallback) fallback = tagged(parseLrc(line.syncedLyrics!), track);
        }
      }
      return fallback;
    },
  };
}

export function betterLyrics(fetcher: Fetch = (...a) => fetch(...a)): LyricsProvider {
  return {
    id: "betterlyrics",
    name: "Better Lyrics",
    async search(track, signal) {
      const c = candidates(track).at(-1)!;
      const q = new URLSearchParams({ s: c.title, a: c.artist });
      if (track.album) q.set("al", track.album);
      if (track.duration) q.set("d", String(Math.round(track.duration)));
      const res = await fetcher(`https://api.betterlyrics.org/getLyrics?${q}`, { signal: AbortSignal.any([signal, AbortSignal.timeout(6000)]) });
      // Without a key, songs that are not already in their cache answer 401.
      if (res.status === 401 || res.status === 404 || res.status === 422) return null;
      if (!res.ok) throw new Error(`Better Lyrics ${res.status}`);
      const { ttml } = (await res.json()) as { ttml?: string };
      if (!ttml) return null;
      const lyrics = parseTtml(ttml);
      if (track.duration && lyrics.lines[lyrics.lines.length - 1].start > track.duration + 2) return null;
      return tagged(lyrics, track);
    },
  };
}

/** The first word-synced answer wins; otherwise the first line-synced one. */
export async function searchAll(providers: LyricsProvider[], track: Track, signal: AbortSignal) {
  let failure: unknown = null;
  let fallback: { lyrics: Lyrics; source: string } | null = null;
  for (const p of providers) {
    try {
      const lyrics = await p.search(track, signal);
      if (lyrics && hasWordTiming(lyrics)) return { lyrics, source: p.id };
      if (lyrics) fallback ??= { lyrics, source: p.id };
    } catch (e) {
      failure = e;
    }
  }
  if (fallback) return fallback;
  if (failure) throw failure;
  return null;
}

export const trackKey = (t: { title: string; artist: string }) => `${norm(cleanArtist(t.artist))}|${norm(cleanTitle(t.title))}`;
