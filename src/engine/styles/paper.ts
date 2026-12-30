import type { Line } from "../../core/types";
import { clamp, rand, cased, type Frame } from "../util";

// Filler text of the printed page, written for this style.
const PROSE = [
  "The square was almost empty when the last shutters came down along the street.",
  "A lamp near the bridge burned steadily, though the wind ruffled the surface of the river.",
  "It was still possible to see where the stones had been taken up and laid again.",
  "Somewhere behind the station a clock struck the quarter and nobody looked up.",
  "By the morning the towers stood nearly level with the clouds over the harbour.",
  "She folded the letter twice, put it away and went to open the window.",
  "The smell of rain came in at intervals with the sound of a chair being moved.",
  "Already a faint brightness showed above the houses on the other bank.",
];
const SERIF = 'Georgia, "Times New Roman", serif';
const PAPER = "#f4f3ee";
const INK = "#26342f";
const YELLOW = "#f5e616";

/** The k-th sentence of a row, drawn at random so that rows do not look alike. */
const sentence = (seed: number, k = 0) => PROSE[Math.floor(rand(seed * 1.7 + k * 7.3) * PROSE.length)];

/** A pale highlight color would not show on paper: the marker turns yellow instead. */
function marker(color: string) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16) / 255);
  const light = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return light > 0.8 ? { fill: YELLOW, ink: INK } : { fill: color, ink: light < 0.45 ? "#ffffff" : INK };
}

/** Text rows from one lyric line to the next. */
const SPACING = 4;
/** The camera leaves this long before a line is sung and takes TRAVEL seconds to reach it. */
const LEAD = 0.9;
const TRAVEL = 1.8;
const widths = new Map<string, number>();

/** Cached for the serif prose only: the lyric font may still be loading. */
function measure(ctx: CanvasRenderingContext2D, s: string) {
  const key = `${ctx.font}|${s}`;
  let width = widths.get(key);
  if (width === undefined) {
    if (widths.size > 4000) widths.clear();
    widths.set(key, (width = ctx.measureText(s).width));
  }
  return width;
}

/**
 * Position along a long line, from one word to the next, averaged over the time around now
 * so that the camera never starts or stops abruptly.
 */
function glide(line: Line, middles: number[], t: number) {
  const at = (time: number) => {
    let n = 0;
    while (n + 1 < middles.length && line.words[n + 1].start <= time) n++;
    if (n + 1 >= middles.length) return middles[n];
    const span = line.words[n + 1].start - line.words[n].start;
    const k = clamp((time - line.words[n].start) / Math.max(0.05, span));
    return middles[n] + (middles[n + 1] - middles[n]) * k;
  };
  let sum = 0;
  let weights = 0;
  for (let i = -12; i <= 12; i++) {
    const weight = 13 - Math.abs(i);
    sum += at(t + i * 0.08) * weight;
    weights += weight;
  }
  return sum / weights;
}

export function drawPage(f: Frame) {
  const { ctx } = f;
  const px = f.h * 0.085 * f.params.size;
  const gap = px * 1.32 * f.params.spread;
  const bold = `800 ${px}px ${f.look.typography.family}, system-ui, sans-serif`;
  const serif = `400 ${px}px ${SERIF}`;

  ctx.save();
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, f.w, f.h);
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.letterSpacing = "0px";
  ctx.font = bold;
  const space = ctx.measureText(" ").width;

  // Every sung line has its own fixed place on one large page.
  const printed: Line[] = f.lines.filter((l) => l.words.length && l.text.trim());
  const place = (i: number) => {
    ctx.font = bold;
    let total = -space;
    const words = printed[i].words.map((word) => {
      const s = cased(f, word.text);
      const width = ctx.measureText(s).width;
      const x = total + space;
      total = x + width;
      return { s, x, width };
    });
    return { words, total, left: (rand(i * 7 + 3) - 0.5) * f.w * 0.8 - total / 2, y: i * SPACING * gap };
  };

  // Where the camera looks on line i: its middle, or along the words when it is too long to fit.
  const view = (i: number) => {
    const { words, total, left, y } = place(i);
    let x = total / 2;
    if (total > f.w * 0.84) x = glide(printed[i], words.map((w) => w.x + w.width / 2), f.t);
    return { x: left + x, y };
  };

  // Blending the moves in order keeps the camera continuous when lines follow closely.
  let next = 0;
  while (next < printed.length && printed[next].start - LEAD <= f.t) next++;
  let camera = printed.length ? view(Math.max(0, next - 4)) : { x: 0, y: 0 };
  for (let i = Math.max(1, next - 3); i < next; i++) {
    const k = (1 - Math.cos(Math.PI * clamp((f.t - (printed[i].start - LEAD)) / TRAVEL))) / 2;
    const to = view(i);
    camera = { x: camera.x + (to.x - camera.x) * k, y: camera.y + (to.y - camera.y) * k };
  }
  const ox = f.w / 2 - camera.x;
  const oy = f.h / 2 - camera.y;

  // Prose laid from a fixed point of the page, outwards, so it never changes while the camera moves.
  const prose = (from: number, y: number, seed: number, step: 1 | -1) => {
    let x = from;
    for (let k = 0; k < 40; k++) {
      const s = `${sentence(seed, k)} `;
      const width = measure(ctx, s);
      const at = step > 0 ? x : x - width;
      if (at + width + ox > 0 && at + ox < f.w) ctx.fillText(s, at + ox, y + oy);
      x += width * step;
      if (step > 0 ? x + ox > f.w : x + ox < 0) break;
    }
  };

  const { fill, ink } = marker(f.look.palette.highlight);
  const first = Math.floor((camera.y - f.h / 2) / gap) - 1;
  const last = Math.ceil((camera.y + f.h / 2) / gap) + 1;
  for (let row = first; row <= last; row++) {
    const i = row / SPACING;
    ctx.fillStyle = INK;
    if (!Number.isInteger(i) || i < 0 || i >= printed.length) {
      ctx.font = `${rand(row * 5) > 0.7 ? "italic " : ""}${serif}`;
      // The row starts well left of anywhere the camera can go.
      prose(-f.w * (4 + rand(row) * 0.4), row * gap, row * 31, 1);
      continue;
    }

    const { words, total, left, y } = place(i);
    ctx.font = serif;
    prose(left - space, y, i * 13 + 1, -1);
    prose(left + total + space, y, i * 13 + 2, 1);

    // The marker follows the voice and stays on the lines already sung.
    let n = -1;
    printed[i].words.forEach((w, k) => { if (w.start <= f.t) n = k; });
    let end = 0;
    if (n >= 0) {
      const w = printed[i].words[n];
      const done = clamp((f.t - w.start) / Math.max(0.05, w.end - w.start));
      end = words[n].x + words[n].width * Math.max(0.15, done);
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.roundRect(left + ox - px * 0.14, y + oy - px * 0.62, end + px * 0.28, px * 1.2, px * 0.14);
      ctx.fill();
    }
    ctx.font = bold;
    for (const w of words) {
      ctx.fillStyle = n >= 0 && w.x < end ? ink : INK;
      ctx.fillText(w.s, left + ox + w.x, y + oy);
    }
  }
  ctx.restore();
}
