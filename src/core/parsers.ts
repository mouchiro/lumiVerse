import { parse as parseYaml } from "yaml";
import type { LyricFormat, Line, Lyrics, Word } from "./types";

export class LyricError extends Error {
  constructor(public code: "format" | "invalid" | "timestamps", detail = "") {
    super(detail || code);
  }
}

const FORMATS: LyricFormat[] = ["lrc", "yrc", "srt", "vtt", "json", "ttml", "yaml"];

export function detectFormat(filename: string): LyricFormat {
  const ext = filename.split(".").pop()?.toLowerCase() as LyricFormat;
  if (!FORMATS.includes(ext)) throw new LyricError("format", ext);
  return ext;
}

/** Spreads a line duration over its words in proportion to their length. */
export function estimateWords(text: string, start: number, end: number): Word[] {
  const parts = text.split(/\s+/).filter(Boolean);
  if (!parts.length) return [];
  const weights = parts.map((p) => p.length + 2);
  const total = weights.reduce((a, b) => a + b, 0);
  // Long instrumental gaps must not stretch the sung words.
  const span = Math.min(end - start, total * 0.16 + 0.4);
  let t = start;
  return parts.map((p, i) => {
    const d = (span * weights[i]) / total;
    const w = { text: p, start: t, end: t + d };
    t += d;
    return w;
  });
}

interface Draft { start: number; end?: number; text: string; words?: Word[] }

function finish(drafts: Draft[], meta: Partial<Lyrics> = {}): Lyrics {
  drafts.sort((a, b) => a.start - b.start);
  const lines: Line[] = [];
  drafts.forEach((d, i) => {
    const text = d.text.trim();
    if (!text) return;
    const next = drafts[i + 1]?.start;
    const end = d.end ?? next ?? d.start + 5;
    const exact = !!d.words?.length;
    const words = exact ? d.words! : estimateWords(text, d.start, end);
    lines.push({ start: d.start, end: Math.max(end, d.start + 0.05), text, words, exactWords: exact });
  });
  if (!lines.length) throw new LyricError("invalid", "no lines");
  return { offset: 0, synced: true, ...meta, lines };
}

export function parseClock(value: string): number {
  const m = value.trim().match(/^(?:(\d+):)?(\d{1,3}):(\d{1,2})(?:[.,](\d{1,3}))?$/);
  if (!m) throw new LyricError("timestamps", value);
  const [, h = "0", min, sec, frac = "0"] = m;
  if (Number(sec) > 59) throw new LyricError("timestamps", value);
  return Number(h) * 3600 + Number(min) * 60 + Number(sec) + Number(frac.padEnd(3, "0")) / 1000;
}

export function formatClock(t: number): string {
  const ms = Math.max(0, Math.round(t * 1000));
  const m = Math.floor(ms / 60000);
  const s = Math.floor(ms / 1000) % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}.${String(ms % 1000).padStart(3, "0")}`;
}

export function parseLrc(src: string): Lyrics {
  const drafts: Draft[] = [];
  const meta: Partial<Lyrics> = {};
  let offset = 0;
  for (const raw of src.split(/\r?\n/)) {
    const tag = raw.match(/^\[(ti|ar|offset|length):(.*)\]\s*$/i);
    if (tag) {
      const v = tag[2].trim();
      const k = tag[1].toLowerCase();
      if (k === "ti") meta.title = v;
      else if (k === "ar") meta.artist = v;
      else if (k === "length") meta.duration = parseClock(v);
      else offset = Number(v) / 1000 || 0;
      continue;
    }
    const stamps: number[] = [];
    let rest = raw;
    let m: RegExpMatchArray | null;
    while ((m = rest.match(/^\s*\[(\d{1,3}:\d{1,2}(?:[.,]\d{1,3})?)\]/))) {
      stamps.push(parseClock(m[1]));
      rest = rest.slice(m[0].length);
    }
    if (!stamps.length) continue;
    // Enhanced LRC: <mm:ss.xx> before each word.
    const tokens = [...rest.matchAll(/<(\d{1,3}:\d{1,2}(?:[.,]\d{1,3})?)>([^<]*)/g)];
    for (const start of stamps) {
      if (!tokens.length) {
        drafts.push({ start, text: rest });
        continue;
      }
      const shift = start - stamps[0];
      const words: Word[] = [];
      tokens.forEach((t, i) => {
        const text = t[2].trim();
        if (!text) return;
        const ws = parseClock(t[1]) + shift;
        const next = tokens[i + 1] ? parseClock(tokens[i + 1][1]) + shift : ws + 0.6;
        words.push({ text, start: ws, end: next });
      });
      drafts.push({ start, text: words.map((w) => w.text).join(" "), words, end: undefined });
    }
  }
  // An empty timed line marks the end of the previous one.
  drafts.sort((a, b) => a.start - b.start);
  drafts.forEach((d, i) => {
    const next = drafts[i + 1];
    if (next && d.end === undefined) d.end = next.start;
  });
  const out = finish(drafts, meta);
  // LRC convention: a positive offset shows lyrics sooner.
  out.offset = -offset;
  return out;
}

/** NetEase YRC: [lineStart,dur](wordStart,dur,0)word, all in milliseconds. */
export function parseYrc(src: string): Lyrics {
  const drafts: Draft[] = [];
  for (const raw of src.split(/\r?\n/)) {
    const head = raw.match(/^\[(\d+),(\d+)\](.*)$/);
    if (!head) continue;
    const start = Number(head[1]) / 1000;
    const words: Word[] = [];
    let text = "";
    for (const m of head[3].matchAll(/\((\d+),(\d+),-?\d+\)((?:(?!\(\d+,\d+,-?\d+\)).)*)/g)) {
      const ws = Number(m[1]) / 1000;
      text += m[3];
      if (m[3].trim()) words.push({ text: m[3].trim(), start: ws, end: ws + Number(m[2]) / 1000 });
    }
    drafts.push({ start, end: start + Number(head[2]) / 1000, text, words });
  }
  return finish(drafts);
}

/** Handles both SRT and WebVTT cue blocks. */
export function parseCues(src: string): Lyrics {
  const drafts: Draft[] = [];
  for (const block of src.replace(/\r/g, "").split(/\n\s*\n/)) {
    const rows = block.split("\n");
    const i = rows.findIndex((r) => r.includes("-->"));
    if (i < 0) continue;
    const [a, b] = rows[i].split("-->");
    const start = parseClock(a.trim());
    const end = parseClock(b.trim().split(/\s+/)[0]);
    if (end <= start) throw new LyricError("timestamps", rows[i]);
    const body = rows.slice(i + 1).join(" ");
    const strip = (s: string) => s.replace(/<[^>]*>/g, "").trim();
    const marks = body.split(/<((?:\d+:)?\d{2}:\d{2}\.\d{3})>/);
    let words: Word[] | undefined;
    if (marks.length > 1) {
      words = [];
      for (let k = 0; k < marks.length; k += 2) {
        const text = strip(marks[k]);
        if (!text) continue;
        const ws = k === 0 ? start : parseClock(marks[k - 1]);
        const we = marks[k + 1] ? parseClock(marks[k + 1]) : end;
        words.push({ text, start: ws, end: we });
      }
    }
    drafts.push({ start, end, text: words ? words.map((w) => w.text).join(" ") : strip(body), words });
  }
  return finish(drafts);
}

export function parseJson(src: string): Lyrics {
  let data: any;
  try {
    data = JSON.parse(src);
  } catch {
    throw new LyricError("invalid", "json");
  }
  const list = Array.isArray(data) ? data : data?.lines;
  if (!Array.isArray(list)) throw new LyricError("invalid", "lines");
  const num = (v: unknown) => {
    if (typeof v !== "number" || !Number.isFinite(v) || v < 0) throw new LyricError("timestamps", String(v));
    return v;
  };
  const drafts: Draft[] = list.map((l: any) => {
    const words: Word[] | undefined =
      Array.isArray(l.words) && l.words.length && l.exactWords !== false
        ? l.words.map((w: any) => ({ text: String(w.text), start: num(w.start), end: num(w.end) }))
        : undefined;
    return {
      start: num(l.start),
      end: l.end === undefined ? undefined : num(l.end),
      text: String(l.text ?? words?.map((w) => w.text).join(" ") ?? ""),
      words,
    };
  });
  const out = finish(drafts, { title: data.title, artist: data.artist, duration: data.duration });
  out.offset = Number(data.offset) || 0;
  return out;
}

/** Lyricsfile 1.0 (YAML, used by LRCLIB). Its offset_ms has no settled meaning, so it is ignored. */
export function parseLyricsfile(src: string): Lyrics {
  let data: any;
  try {
    data = parseYaml(src);
  } catch {
    throw new LyricError("invalid", "yaml");
  }
  if (!Array.isArray(data?.lines)) throw new LyricError("invalid", "lines");
  const sec = (v: unknown) => (typeof v === "number" && v >= 0 ? v / 1000 : undefined);
  const drafts: Draft[] = [];
  for (const l of data.lines) {
    const start = sec(l?.start_ms);
    if (start === undefined) continue;
    const end = sec(l.end_ms);
    const raw: any[] = Array.isArray(l.words) ? l.words : [];
    const timed = raw.length > 0 && raw.every((w) => sec(w?.start_ms) !== undefined);
    const words: Word[] = [];
    if (timed)
      raw.forEach((w, i) => {
        const text = String(w.text ?? "").trim();
        if (!text) return;
        const ws = sec(w.start_ms)!;
        const we = sec(w.end_ms) ?? sec(raw[i + 1]?.start_ms) ?? end ?? ws + 0.6;
        words.push({ text, start: ws, end: Math.max(we, ws) });
      });
    drafts.push({ start, end, text: String(l.text ?? words.map((w) => w.text).join(" ")), words: words.length ? words : undefined });
  }
  return finish(drafts);
}

function ttmlTime(value: string): number {
  const parts = value.replace(/s$/, "").split(":").map(Number);
  if (!value || parts.some((n) => !Number.isFinite(n))) throw new LyricError("timestamps", value);
  return parts.reduce((total, n) => total * 60 + n, 0);
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const decode = (s: string) =>
  s.replace(/&(#x?[0-9a-f]+|\w+);/gi, (all, e: string) =>
    e[0] === "#" ? String.fromCodePoint(e[1] === "x" ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : ENTITIES[e] ?? all);

/** TTML with timed spans (words or syllables). Translations and backing vocals are left out. */
export function parseTtml(src: string): Lyrics {
  const drafts: Draft[] = [];
  for (const p of src.matchAll(/<p\b([^>]*)>([\s\S]*?)<\/p>/g)) {
    const attr = (tag: string, name: string) => tag.match(new RegExp(`(?:^|\\s)${name}="([^"]*)"`))?.[1];
    const begin = attr(p[1], "begin");
    if (!begin) continue;
    const end = attr(p[1], "end");
    const words: Word[] = [];
    let text = "";
    let span: { start: number; end: number } | null = null;
    let skipped = 0;
    let joined = false;
    for (const token of p[2].match(/<[^>]*>|[^<]+/g) ?? []) {
      if (token.startsWith("</")) {
        if (skipped) skipped--;
        else span = null;
      } else if (token.startsWith("<")) {
        if (token.endsWith("/>")) continue;
        if (skipped || /ttm:role="x-/.test(token)) skipped++;
        else {
          const b = attr(token, "begin");
          const e = attr(token, "end");
          span = b && e ? { start: ttmlTime(b), end: ttmlTime(e) } : null;
        }
      } else if (!skipped) {
        const value = decode(token);
        text += value;
        if (span && value.trim()) {
          // Spans with no space between them are syllables of one word.
          const last = words[words.length - 1];
          if (joined && last && !/^\s/.test(value)) Object.assign(last, { text: last.text + value.trim(), end: span.end });
          else words.push({ text: value.trim(), ...span });
          joined = !/\s$/.test(value);
        } else if (/\s/.test(value)) joined = false;
      }
    }
    drafts.push({ start: ttmlTime(begin), end: end ? ttmlTime(end) : undefined, text: text.replace(/\s+/g, " "), words: words.length ? words : undefined });
  }
  return finish(drafts);
}

export function parseLyrics(src: string, format: LyricFormat): Lyrics {
  const text = src.replace(/^\uFEFF/, "");
  if (format === "lrc") return parseLrc(text);
  if (format === "yrc") return parseYrc(text);
  if (format === "json") return parseJson(text);
  if (format === "ttml") return parseTtml(text);
  if (format === "yaml") return parseLyricsfile(text);
  return parseCues(text);
}

export function toJson(l: Lyrics): string {
  return JSON.stringify({ app: "LumiVerse", version: 1, ...l }, null, 2);
}

export function validate(lines: Line[]): { line: number; problem: "order" | "duration" | "empty" }[] {
  const out: { line: number; problem: "order" | "duration" | "empty" }[] = [];
  lines.forEach((l, i) => {
    if (!l.text.trim()) out.push({ line: i, problem: "empty" });
    if (l.end <= l.start) out.push({ line: i, problem: "duration" });
    if (i && l.start < lines[i - 1].start) out.push({ line: i, problem: "order" });
  });
  return out;
}
