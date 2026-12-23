import { rgba } from "../../core/color";
import { at, back, cased, clamp, colorFor, easeOut, font, layout, rand, text, type Frame } from "../util";
import { amount, size, spread, type StyleDef } from "./types";

function centred(f: Frame, px: number) {
  for (const p of layout(f, px * f.unit * f.params.size)) {
    font(f, p.size);
    text(f, p.text, p.x, p.y, { color: colorFor(f, p.word), alpha: p.word.started ? easeOut(p.word.in) : 0.2 });
  }
}

export const visual: StyleDef[] = [
  {
    id: "warp", name: "Warp", category: "Distortion", distortion: "warp", params: [size(), amount()],
    draw: (f) => centred(f, 100),
  },
  {
    id: "fisheye", name: "Fisheye", category: "Distortion", distortion: "fisheye", params: [size(), amount()],
    draw(f) {
      const cur = [...f.words].reverse().find((w) => w.started) ?? f.words[0];
      const s = cased(f, cur.text);
      font(f, f.h * 0.34);
      const px = Math.min(f.h * 0.34, (f.h * 0.34 * f.w * 0.78) / Math.max(1, f.ctx.measureText(s).width)) * f.params.size;
      at(f, f.w / 2, f.h * 0.47, () => { font(f, px); text(f, s, 0, 0, { color: colorFor(f, cur) }); }, 0, 0.75 + 0.25 * back(cur.in));
      font(f, f.h * 0.045);
      text(f, cased(f, f.line.text), f.w / 2, f.h * 0.82, { color: f.look.palette.secondary });
    },
  },
  {
    id: "fisheye-visual", name: "Fisheye Visual", category: "Distortion", distortion: "fisheye", params: [size(), amount()],
    draw(f) {
      const pal = f.look.palette;
      f.ctx.lineWidth = 2 * f.unit;
      for (let k = 0; k < 9; k++) {
        const r = ((k / 9 + f.clock * 0.06) % 1) * f.w * 0.62;
        f.ctx.strokeStyle = rgba(k % 2 ? pal.secondary : pal.highlight, 0.35 * (1 - r / (f.w * 0.62)));
        f.ctx.strokeRect(f.w / 2 - r, f.h / 2 - r * 0.56, r * 2, r * 1.12);
      }
      const words = f.words.filter((w) => w.started).slice(-3);
      words.forEach((w, i) => {
        const y = f.h / 2 + (i - (words.length - 1) / 2) * f.h * 0.2 * f.params.size;
        at(f, f.w / 2, y, () => { font(f, f.h * 0.18 * f.params.size); text(f, cased(f, w.text), 0, 0, { color: colorFor(f, w) }); }, 0, back(w.in));
      });
    },
  },
  {
    id: "prism", name: "Prism", category: "Distortion", distortion: "prism", params: [size(), amount()],
    draw(f) {
      const pal = f.look.palette;
      for (const p of layout(f, f.unit * 90 * f.params.size)) {
        if (!p.word.started) continue;
        const split = (6 + (1 - easeOut(p.word.in)) * 46) * f.params.amount * f.unit;
        font(f, p.size);
        f.ctx.save();
        f.ctx.globalCompositeOperation = "screen";
        text(f, p.text, p.x - split, p.y - split * 0.35, { color: pal.highlight, alpha: 0.7 });
        text(f, p.text, p.x + split, p.y + split * 0.35, { color: pal.secondary, alpha: 0.7 });
        f.ctx.restore();
        text(f, p.text, p.x, p.y, { color: pal.primary, alpha: p.word.in });
      }
    },
  },
  {
    id: "visual", name: "Visual", category: "Dynamic", params: [size(), amount()],
    draw(f) {
      // Bars react to the word timestamps; no audio is captured.
      const n = 48, bw = f.w / n;
      const last = [...f.words].reverse().find((w) => w.started);
      const beat = last ? Math.exp(-last.age * 4) : 0;
      for (let i = 0; i < n; i++) {
        const h = (0.04 + beat * 0.22 * rand(i + (last?.i ?? 0) * 7 + f.index)) * f.h * f.params.amount;
        f.ctx.fillStyle = rgba(i % 2 ? f.look.palette.highlight : f.look.palette.secondary, 0.55);
        f.ctx.fillRect(i * bw + bw * 0.2, f.h - h, bw * 0.6, h);
      }
      centred(f, 84);
    },
  },
  {
    id: "constellation", name: "Constellation", category: "Particles", params: [size(), spread()],
    draw(f) {
      const pal = f.look.palette;
      const count = Math.min(f.words.length, f.look.animation.maxWords);
      const first = Math.floor(Math.max(0, f.words.filter((w) => w.started).length - 1) / count) * count;
      const page = f.words.slice(first, first + count);
      const cols = Math.ceil(Math.sqrt(page.length * 1.6)), rows = Math.ceil(page.length / cols);
      const pts = page.map((w, i) => {
        const seed = f.index * 17 + w.i;
        const gx = (i % cols) + 0.5 - cols / 2, gy = Math.floor(i / cols) + 0.5 - rows / 2;
        return {
          w,
          x: f.w / 2 + ((gx + (rand(seed) - 0.5) * 0.4) * f.w * 0.7 * f.params.spread) / Math.max(cols, 3) + Math.sin(f.clock * 0.6 + seed) * 8 * f.unit,
          y: f.h / 2 + ((gy + (rand(seed + 1) - 0.5) * 0.6) * f.h * 0.6 * f.params.spread) / Math.max(rows, 3),
        };
      });
      f.ctx.strokeStyle = rgba(pal.secondary, 0.6);
      f.ctx.lineWidth = 1.5 * f.unit;
      pts.forEach((p, i) => {
        if (!i || !p.w.started) return;
        const a = pts[i - 1], k = easeOut(p.w.in);
        f.ctx.beginPath();
        f.ctx.moveTo(a.x, a.y);
        f.ctx.lineTo(a.x + (p.x - a.x) * k, a.y + (p.y - a.y) * k);
        f.ctx.stroke();
      });
      for (const p of pts) {
        f.ctx.fillStyle = p.w.active ? pal.highlight : pal.secondary;
        f.ctx.beginPath();
        f.ctx.arc(p.x, p.y, (p.w.active ? 9 : 4) * f.unit, 0, Math.PI * 2);
        f.ctx.fill();
        if (!p.w.started) continue;
        font(f, f.unit * (p.w.active ? 70 : 46) * f.params.size);
        text(f, cased(f, p.w.text), p.x, p.y - 46 * f.unit * f.params.size, { color: colorFor(f, p.w), alpha: p.w.in });
      }
    },
  },
  {
    id: "scatter", name: "Scatter", category: "Particles", params: [size(), spread()],
    draw(f) {
      for (const p of layout(f, f.unit * 82 * f.params.size)) {
        if (!p.word.started) continue;
        font(f, p.size);
        let x = p.x - p.width / 2;
        [...p.text].forEach((c, i) => {
          const seed = f.index * 101 + p.word.i * 13 + i;
          font(f, p.size);
          const cw = f.ctx.measureText(c).width;
          const gather = 1 - easeOut(clamp(p.word.in * 1.3 - rand(seed) * 0.3));
          const fly = gather + f.exit * f.exit;
          const ox = (rand(seed + 1) - 0.5) * f.w * 0.5 * f.params.spread * fly;
          const oy = (rand(seed + 2) - 0.5) * f.h * 0.7 * f.params.spread * fly;
          const jitter = (rand(seed + 4) - 0.5) * p.size * 0.2 * f.params.spread;
          at(f, x + cw / 2 + ox, p.y + oy + jitter, () => text(f, c, 0, 0, { color: colorFor(f, p.word), alpha: 1 - gather * 0.7 }),
            (rand(seed + 3) - 0.5) * (5 * fly + 0.3 * f.params.spread));
          x += cw;
        });
      }
    },
  },
];

