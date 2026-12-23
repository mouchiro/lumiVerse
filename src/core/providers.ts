import { parseLrc } from "./parsers";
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

interface LrcLibRecord { duration: number; syncedLyrics: string | null; trackName: string; artistName: string }

const norm = (s: string) => s.normalize("NFD").replace(/[^\p{L}\p{N}]/gu, "").toLowerCase();

export function lrclib(fetcher: Fetch = (...a) => fetch(...a)): LyricsProvider {
  const base = "https://lrclib.net/api";
  return {
    id: "lrclib",
    name: "LRCLIB",
    async search(track, signal) {
      for (const c of candidates(track)) {
        const q = new URLSearchParams({ track_name: c.title, artist_name: c.artist });
        const res = await fetcher(`${base}/search?${q}`, { signal });
        if (!res.ok) throw new Error(`LRCLIB ${res.status}`);
        const rows = (await res.json()) as LrcLibRecord[];
        const fits = rows
          .filter((r) => r.syncedLyrics)
          .filter((r) => norm(r.trackName).includes(norm(c.title)) || norm(c.title).includes(norm(r.trackName)))
          // A different duration means a different edit, whose timestamps would be wrong.
          .filter((r) => !track.duration || Math.abs(r.duration - track.duration) <= 4)
          .sort((a, b) => Math.abs(a.duration - track.duration) - Math.abs(b.duration - track.duration));
        if (fits[0]) {
          return { ...parseLrc(fits[0].syncedLyrics!), title: track.title, artist: track.artist, duration: track.duration };
        }
      }
      return null;
    },
  };
}

export async function searchAll(providers: LyricsProvider[], track: Track, signal: AbortSignal) {
  let failure: unknown = null;
  for (const p of providers) {
    try {
      const lyrics = await p.search(track, signal);
      if (lyrics) return { lyrics, source: p.id };
    } catch (e) {
      failure = e;
    }
  }
  if (failure) throw failure;
  return null;
}

export const trackKey = (t: { title: string; artist: string }) => `${norm(cleanArtist(t.artist))}|${norm(cleanTitle(t.title))}`;
