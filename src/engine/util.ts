import type { Line, Look, Word } from "../core/types";

export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const easeOut = (x: number) => 1 - (1 - clamp(x)) ** 3;
export const easeInOut = (x: number) => { x = clamp(x); return x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2; };
export const back = (x: number) => { x = clamp(x); return 1 + 2.7 * (x - 1) ** 3 + 1.7 * (x - 1) ** 2; };
export const spring = (x: number) => (x <= 0 ? 0 : 1 - Math.exp(-5 * x) * Math.cos(11 * x));

/** Deterministic noise so layouts stay stable between frames. */
export function rand(seed: number) {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

export interface WordState extends Word {
  i: number;
  /** 0 to 1 entrance progress. */
  in: number;
  /** 0 to 1 progress through the sung word. */
  sung: number;
  age: number;
  started: boolean;
  active: boolean;
}

export interface Frame {
  ctx: CanvasRenderingContext2D;
  w: number;
  h: number;
  t: number;
  clock: number;
  lines: Line[];
  index: number;
  line: Line;
  words: WordState[];
  /** Entrance and exit progress of the current line. */
  enter: number;
  exit: number;
  look: Look;
  params: Record<string, number>;
  unit: number;
}

export function font(f: Frame, size: number, family = f.look.typography.family, weight = f.look.typography.weight) {
  const ty = f.look.typography;
  f.ctx.font = `${ty.italic ? "italic " : ""}${weight} ${size}px ${family}, system-ui, sans-serif`;
  f.ctx.letterSpacing = `${(ty.letterSpacing * size) / 100}px`;
}

export function cased(f: Frame, s: string) {
  const c = f.look.typography.textCase;
  return c === "upper" ? s.toLocaleUpperCase() : c === "lower" ? s.toLocaleLowerCase() : s;
}

export function colorFor(f: Frame, w: WordState, base = f.look.palette.primary) {
  if (w.active && f.look.typography.highlightWord) return f.look.palette.highlight;
  return w.started ? base : f.look.palette.secondary;
}

export interface TextOpts { color?: string | CanvasGradient; alpha?: number; align?: CanvasTextAlign; blur?: number }

export function text(f: Frame, s: string, x: number, y: number, o: TextOpts = {}) {
  const { ctx, look } = f;
  const ty = look.typography;
  ctx.save();
  ctx.globalAlpha *= clamp((o.alpha ?? 1) * ty.opacity);
  ctx.textAlign = o.align ?? "center";
  ctx.textBaseline = "middle";
  if (o.blur) ctx.filter = `blur(${o.blur}px)`;
  if (ty.shadow) { ctx.shadowColor = "rgba(0,0,0,0.7)"; ctx.shadowBlur = ty.shadow * f.unit; ctx.shadowOffsetY = ty.shadow * f.unit * 0.25; }
  if (ty.outline) {
    ctx.lineJoin = "round";
    ctx.lineWidth = ty.outline * f.unit * 2;
    ctx.strokeStyle = look.palette.background;
    ctx.strokeText(s, x, y);
  }
  ctx.fillStyle = o.color ?? look.palette.primary;
  ctx.fillText(s, x, y);
  ctx.restore();
}

export interface Placed { word: WordState; text: string; x: number; y: number; width: number; size: number; row: number }

/** Wraps the current line into rows, shrinking the size until it fits the safe area. */
export function layout(f: Frame, size: number, opts: { maxWidth?: number; maxHeight?: number; align?: string; cy?: number; family?: string } = {}): Placed[] {
  const ty = f.look.typography;
  const anim = f.look.animation;
  const margin = (ty.margin / 100) * f.w;
  const maxW = Math.min(opts.maxWidth ?? f.w, f.w - margin * 2, (ty.maxWidth / 100) * f.w);
  const maxH = opts.maxHeight ?? f.h * 0.8;
  const align = opts.align ?? ty.align;
  // Long lines are shown in pages of at most maxWords words.
  const active = Math.max(0, f.words.filter((w) => w.started).length - 1);
  const page = Math.floor(active / anim.maxWords);
  const words = f.words.slice(page * anim.maxWords, (page + 1) * anim.maxWords);
  for (let attempt = 0; ; attempt++) {
    font(f, size, opts.family);
    const space = f.ctx.measureText(" ").width + (ty.wordSpacing * size) / 100;
    const rows: { items: { word: WordState; text: string; width: number }[]; width: number }[] = [];
    let widest = 0;
    for (const word of words) {
      const s = cased(f, word.text);
      const width = f.ctx.measureText(s).width;
      widest = Math.max(widest, width);
      let row = rows[rows.length - 1];
      if (!row || row.width + space + width > maxW) rows.push((row = { items: [], width: -space }));
      row.items.push({ word, text: s, width });
      row.width += space + width;
    }
    const lh = size * ty.lineSpacing;
    const tooBig = widest > maxW || rows.length * lh > maxH || rows.length > anim.maxLines;
    if (tooBig && ty.autoScale && attempt < 14) { size *= 0.88; continue; }
    const top = (opts.cy ?? f.h / 2) - ((rows.length - 1) * lh) / 2;
    return rows.flatMap((row, r) => {
      let x = align === "left" ? (f.w - maxW) / 2 : align === "right" ? (f.w + maxW) / 2 - row.width : (f.w - row.width) / 2;
      return row.items.map((it) => {
        const placed = { ...it, x: x + it.width / 2, y: top + r * lh, size, row: r };
        x += it.width + space;
        return placed;
      });
    });
  }
}

/** Runs `draw` in a coordinate system centred on the word. */
export function at(f: Frame, x: number, y: number, draw: () => void, rot = 0, sx = 1, sy = sx, skew = 0) {
  f.ctx.save();
  f.ctx.translate(x, y);
  if (rot) f.ctx.rotate(rot);
  if (skew) f.ctx.transform(1, 0, skew, 1, 0, 0);
  f.ctx.scale(sx || 1e-4, sy || 1e-4);
  draw();
  f.ctx.restore();
}
