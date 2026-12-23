import type { Line, Lyrics, Playback } from "./types";

/**
 * Derives the song position from the player's own reports, never from app uptime.
 * Small disagreements are absorbed gradually; large ones are treated as seeks.
 */
export class PlaybackClock {
  private base = 0;
  private at = 0;
  private rate = 1;
  private playing = false;
  private correction = 0;
  private key = "";
  private duration = 0;

  update(p: Playback | null, now = Date.now()) {
    if (!p) {
      this.base = this.position(now);
      this.playing = false;
      this.at = now;
      this.correction = 0;
      return;
    }
    const key = `${p.source}\u0000${p.track.title}\u0000${p.track.artist}`;
    const reported = p.position + (p.playing ? (Math.max(0, now - p.sampledAt) / 1000) * p.rate : 0);
    const predicted = this.position(now);
    const drift = predicted - reported;
    const smooth = key === this.key && p.playing && this.playing && Math.abs(drift) < 0.6;
    this.base = reported;
    this.at = now;
    this.correction = smooth ? drift : 0;
    this.playing = p.playing;
    this.rate = p.rate || 1;
    this.key = key;
    this.duration = p.track.duration;
  }

  position(now = Date.now()): number {
    const elapsed = this.playing ? Math.max(0, now - this.at) / 1000 : 0;
    const fade = this.correction * Math.max(0, 1 - elapsed / 1.5);
    const pos = this.base + elapsed * this.rate + fade;
    return this.duration > 0 ? Math.min(pos, this.duration) : pos;
  }

  get isPlaying() {
    return this.playing;
  }
}

/** Index of the last line that has started, or -1. */
export function lineIndexAt(lines: Line[], t: number): number {
  let lo = 0;
  let hi = lines.length - 1;
  let found = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (lines[mid].start <= t) {
      found = mid;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  return found;
}

export function wordIndexAt(line: Line, t: number): number {
  let i = -1;
  while (i + 1 < line.words.length && line.words[i + 1].start <= t) i++;
  return i;
}

/** A positive offset delays the lyrics. */
export function lyricTime(lyrics: Lyrics, position: number, userOffset = 0) {
  return position - lyrics.offset - userOffset;
}
