import { mix, rgba } from "../../core/color";
import { at, back, cased, colorFor, easeOut, font, layout, rand, text, type Frame } from "../util";
import { amount, size, spread, tilt, type StyleDef } from "./types";

const started = (f: Frame) => f.words.filter((w) => w.started);

/** Largest size up to `max` at which `s` fits in `width`. */
function fit(f: Frame, s: string, max: number, width: number) {
  font(f, max);
  return Math.min(max, (max * width) / Math.max(1, f.ctx.measureText(s).width));
}

export const extra: StyleDef[] = [
  {
    id: "color-block", name: "Color Block", category: "Typography", params: [size(), tilt()],
    draw(f) {
      const word = started(f).at(-1) ?? f.words[0];
      const s = cased(f, word.text);
      const k = back(word.in);
      const skew = (rand(f.index * 7 + word.i) - 0.5) * 0.08 * f.params.tilt;
      const w = f.w * 0.66, h = f.h * 0.56;
      at(f, f.w / 2, f.h / 2, () => {
        f.ctx.fillStyle = f.look.palette.highlight;
        f.ctx.beginPath();
        f.ctx.moveTo(-w / 2, -h / 2 + skew * h);
        f.ctx.lineTo(w / 2, -h / 2 - skew * h);
        f.ctx.lineTo(w / 2 - skew * w * 0.3, h / 2);
        f.ctx.lineTo(-w / 2 + skew * w * 0.3, h / 2 - skew * h);
        f.ctx.fill();
        const px = fit(f, s, f.h * 0.24 * f.params.size, w * 0.86);
        font(f, px);
        text(f, s, 0, 0, { color: f.look.palette.background });
      }, 0, 0.9 + 0.1 * k);
    },
  },
  {
    id: "orbit", name: "Orbit", category: "3D", params: [size(), spread()],
    draw(f) {
      const words = started(f);
      const cur = words.at(-1);
      if (!cur) return;
      const cx = f.w / 2, cy = f.h / 2;
      const radius = f.h * 0.3 * f.params.spread;
      const glow = f.ctx.createRadialGradient(cx, cy, 0, cx, cy, radius * 1.25);
      glow.addColorStop(0, rgba(f.look.palette.background, 0.9));
      glow.addColorStop(0.8, rgba(f.look.palette.highlight, 0.14));
      glow.addColorStop(1, rgba(f.look.palette.highlight, 0));
      f.ctx.fillStyle = glow;
      f.ctx.fillRect(0, 0, f.w, f.h);
      const turn = (1 - easeOut(cur.in)) * 0.6;
      words.slice(-7, -1).reverse().forEach((w, i) => {
        const a = -Math.PI / 2 - (i + 1) * 0.72 + turn;
        at(f, cx + Math.cos(a) * radius, cy + Math.sin(a) * radius, () => {
          font(f, f.h * 0.07 * f.params.size);
          text(f, cased(f, w.text), 0, 0, { alpha: 1 - i * 0.13 });
        }, a + Math.PI / 2);
      });
      const s = cased(f, cur.text);
      at(f, cx, cy, () => { font(f, fit(f, s, f.h * 0.17 * f.params.size, radius * 1.7)); text(f, s, 0, 0, { color: colorFor(f, cur) }); }, 0, back(cur.in));
    },
  },
  {
    id: "page", name: "Page", category: "Minimal", params: [size(), spread()],
    draw(f) {
      const pal = f.look.palette;
      const w = f.w * 0.82, left = (f.w - w) / 2;
      f.ctx.fillStyle = mix("#ffffff", pal.highlight, 0.08);
      f.ctx.fillRect(left, f.h * 0.07, w, f.h * 0.86);
      f.ctx.save();
      f.ctx.beginPath();
      f.ctx.rect(left, f.h * 0.07, w, f.h * 0.86);
      f.ctx.clip();
      const px = f.h * 0.045 * f.params.size;
      const gap = px * 1.9 * f.params.spread;
      const slide = (1 - easeOut(f.enter)) * gap;
      for (let d = -7; d <= 7; d++) {
        const line = f.lines[f.index + d];
        if (!line) continue;
        const y = f.h / 2 + d * gap + slide;
        const s = cased(f, line.text);
        const s2 = fit(f, s, px, w * 0.9);
        if (d) { font(f, s2); text(f, s, f.w / 2, y, { color: "#3a3740", alpha: Math.max(0.25, 0.85 - Math.abs(d) * 0.1) }); continue; }
        for (const p of layout(f, px * 1.25, { cy: y, maxWidth: w * 0.9, maxHeight: gap * 2, align: "center" })) {
          if (p.word.active) {
            f.ctx.fillStyle = pal.highlight;
            f.ctx.fillRect(p.x - p.width / 2 - 6 * f.unit, p.y - p.size * 0.6, p.width + 12 * f.unit, p.size * 1.2);
          }
          font(f, p.size);
          text(f, p.text, p.x, p.y, { color: p.word.active ? "#ffffff" : "#141218" });
        }
      }
      f.ctx.restore();
    },
  },
  {
    id: "tower", name: "Tower", category: "Typography", params: [size(), spread()],
    draw(f) {
      const words = started(f).slice(-f.look.animation.maxLines);
      const px = f.h * 0.16 * f.params.size;
      const lh = px * 0.82 * f.params.spread;
      const lift = words.length ? (1 - easeOut(words.at(-1)!.in)) * lh : 0;
      words.forEach((w, i) => {
        const s = cased(f, w.text);
        font(f, fit(f, s, px, f.w * 0.8));
        text(f, s, f.w / 2, f.h / 2 + (i - (words.length - 1) / 2) * lh + lift, { color: colorFor(f, w), alpha: i === words.length - 1 ? w.in : 1 });
      });
    },
  },
  {
    id: "duo", name: "Duo", category: "Dynamic", params: [size(), tilt()],
    draw(f) {
      const words = started(f);
      const cur = words.at(-1);
      if (!cur) return;
      const s = cased(f, cur.text);
      const px = fit(f, s, f.h * 0.34 * f.params.size, f.w * 0.72);
      const side = cur.i % 2 ? 1 : -1;
      const k = easeOut(cur.in);
      at(f, f.w / 2 + side * (1 - k) * f.w * 0.2, f.h * 0.54, () => { font(f, px); text(f, s, 0, 0, { color: colorFor(f, cur) }); }, -0.07 * f.params.tilt);
      const prev = words.at(-2);
      if (!prev) return;
      font(f, px);
      const half = f.ctx.measureText(s).width / 2;
      font(f, px * 0.38);
      text(f, cased(f, prev.text), f.w / 2 - half, f.h * 0.54 - px * 0.68, { align: "left" });
    },
  },
  {
    id: "relief", name: "Relief", category: "3D", params: [size(), amount()],
    draw(f) {
      const pal = f.look.palette;
      const depth = Math.round(14 * f.params.amount);
      const lean = Math.sin(f.clock * 0.9) * 0.6;
      const words = started(f).slice(-3);
      words.forEach((w, i) => {
        const s = cased(f, w.text);
        const px = fit(f, s, f.h * 0.2 * f.params.size, f.w * 0.7);
        const y = f.h / 2 + (i - (words.length - 1) / 2) * f.h * 0.19 * f.params.size;
        at(f, f.w / 2, y, () => {
          font(f, px);
          for (let d = depth; d > 0; d--) text(f, s, d * lean * f.unit * 1.6, d * f.unit * 1.8, { color: mix(pal.highlight, pal.background, 0.3 + (0.5 * d) / depth) });
          text(f, s, 0, 0, { color: w.active ? pal.primary : mix(pal.primary, pal.highlight, 0.45) });
        }, 0, back(w.in));
      });
    },
  },
  {
    id: "starfield", name: "Starfield", category: "Particles", params: [size(), amount()],
    draw(f) {
      const pal = f.look.palette;
      const reach = Math.hypot(f.w, f.h) / 2;
      f.ctx.lineWidth = 2 * f.unit;
      for (let i = 0; i < 70 * f.params.amount; i++) {
        const a = rand(i) * Math.PI * 2;
        const z = (rand(i + 500) + f.clock * (0.05 + rand(i + 900) * 0.12)) % 1;
        const r = z * z * reach;
        f.ctx.strokeStyle = rgba(i % 3 ? pal.primary : pal.highlight, z * 0.7);
        f.ctx.beginPath();
        f.ctx.moveTo(f.w / 2 + Math.cos(a) * r, f.h / 2 + Math.sin(a) * r);
        f.ctx.lineTo(f.w / 2 + Math.cos(a) * r * (1 + z * 0.08), f.h / 2 + Math.sin(a) * r * (1 + z * 0.08));
        f.ctx.stroke();
      }
      const cur = started(f).at(-1);
      if (!cur) return;
      const s = cased(f, cur.text);
      const px = fit(f, s, f.h * 0.17 * f.params.size, f.w * 0.65);
      for (let g = 3; g >= 0; g--) {
        const z = Math.max(0.05, easeOut(cur.in) - g * 0.14);
        at(f, f.w / 2, f.h / 2, () => { font(f, px); text(f, s, 0, 0, { color: colorFor(f, cur), alpha: g ? 0.16 : 1 }); }, 0, z);
      }
    },
  },
];
