import type { Line } from "../../core/types";
import { drawIcon } from "../drawIcon";
import { at, back, cased, clamp, easeOut, font, text, type Frame } from "../util";
import { iconsForLine } from "../wordIcons";

const cache = new WeakMap<Line, (string | null)[]>();
const iconsOf = (line: Line) => {
  let icons = cache.get(line);
  if (!icons) cache.set(line, (icons = iconsForLine(line.words.map((w) => w.text))));
  return icons;
};

interface Item { s: string; icon: string | null; key: number }
/** Resting places: the sung word, then the two words before it, climbing up the arc. */
const SLOTS = [{ y: 0.66, size: 0.29, bend: 0 }, { y: 0.31, size: 0.125, bend: 1 }, { y: 0.17, size: 0.066, bend: 1 }, { y: 0.07, size: 0.02, bend: 1 }];

function place(f: Frame, item: Item, from: number, to: number, k: number, color: string, alpha: number) {
  const mix = (a: number, b: number) => a + (b - a) * k;
  const bend = mix(SLOTS[from].bend, SLOTS[to].bend);
  const y = f.h * mix(SLOTS[from].y, SLOTS[to].y);
  let px = f.h * mix(SLOTS[from].size, SLOTS[to].size) * f.params.size;
  font(f, px);
  const gap = item.icon ? px * 1.3 : 0;
  const fit = Math.min(1, (f.w * 0.82) / (f.ctx.measureText(item.s).width + gap));
  px *= fit;
  font(f, px);
  const width = f.ctx.measureText(item.s).width;
  const total = width + gap * fit;
  const iconFirst = item.key % 2 === 0;
  const radius = f.w * 0.95;
  // Distance along the line becomes an angle on a large circle.
  const along = (offset: number, draw: () => void) => {
    const a = (offset / radius) * bend;
    const x = bend ? f.w / 2 + (radius / bend) * Math.sin(a) : f.w / 2 + offset;
    at(f, x, y + (bend ? (radius / bend) * (1 - Math.cos(a)) : 0), draw, a);
  };
  let cursor = -total / 2;
  const icon = () => {
    if (!item.icon) return;
    along(cursor + px * 0.55, () => { f.ctx.globalAlpha *= alpha; drawIcon(f.ctx, item.icon!, px * 1.05, color); });
    cursor += gap * fit;
  };
  if (iconFirst) icon();
  let before = "";
  for (const ch of Array.from(item.s)) {
    const next = before + ch;
    const left = f.ctx.measureText(before).width, right = f.ctx.measureText(next).width;
    along(cursor + (left + right) / 2, () => { font(f, px); text(f, ch, 0, 0, { color, alpha }); });
    before = next;
  }
  cursor += width + (gap * fit - px * 1.1);
  if (!iconFirst && item.icon) { cursor = total / 2 - px * 1.1; icon(); }
}

export function arcStyle(f: Frame) {
  const current = Math.max(0, f.words.filter((w) => w.started).length - 1);
  const item = (line: Line, i: number): Item => ({ s: cased(f, line.words[i].text), icon: iconsOf(line)[i], key: i });
  const history: Item[] = [];
  for (let l = f.index, i = current; history.length < 4 && l >= 0; i--) {
    if (i < 0) { if (--l < 0) break; i = f.lines[l].words.length; continue; }
    history.push(item(f.lines[l], i));
  }
  const word = f.words[current];
  const k = easeOut(clamp(word.in));
  const { primary, highlight } = f.look.palette;
  for (let n = history.length - 1; n >= 1; n--) {
    if (n === 3 && k >= 1) continue;
    place(f, history[n], n - 1, n, k, highlight, n === 3 ? 1 - k : 1);
  }
  if (!history.length) return;
  f.ctx.save();
  f.ctx.translate(f.w / 2, f.h * SLOTS[0].y);
  const pop = 0.7 + 0.3 * back(word.in);
  f.ctx.scale(pop, pop);
  f.ctx.translate(-f.w / 2, -f.h * SLOTS[0].y);
  place(f, history[0], 0, 0, 0, primary, clamp(word.in * 2));
  f.ctx.restore();
}
