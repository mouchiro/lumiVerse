import { at, back, clamp, colorFor, easeOut, font, layout, rand, spring, text } from "../util";
import { amount, size, spread, tilt, type StyleDef } from "./types";

export const dynamic: StyleDef[] = [
  {
    id: "ship", name: "Ship", category: "Dynamic", params: [size(), amount()],
    draw(f) {
      const a = f.params.amount * f.look.animation.intensity;
      const drift = (f.t - f.line.start) * 14 * f.unit - 30 * f.unit;
      for (const p of layout(f, f.unit * 76 * f.params.size)) {
        const phase = p.x / (210 * f.unit) - f.clock * 2;
        const rise = (1 - easeOut(p.word.in)) * f.h * 0.14;
        at(f, p.x + drift, p.y + Math.sin(phase) * 24 * a * f.unit + rise, () => {
          font(f, p.size);
          text(f, p.text, 0, 0, { color: colorFor(f, p.word), alpha: p.word.in });
        }, Math.cos(phase) * 0.09 * a);
      }
      f.ctx.strokeStyle = f.look.palette.secondary;
      f.ctx.lineWidth = 2 * f.unit;
      for (let r = 0; r < 3; r++) {
        f.ctx.globalAlpha = 0.35 - r * 0.1;
        f.ctx.beginPath();
        for (let x = 0; x <= f.w; x += 16) f.ctx.lineTo(x, f.h * (0.8 + r * 0.05) + Math.sin(x / 120 + f.clock * (2 - r * 0.4)) * 12 * a * f.unit);
        f.ctx.stroke();
      }
      f.ctx.globalAlpha = 1;
    },
  },
  {
    id: "recoil", name: "Recoil", category: "Dynamic", params: [size(), amount()],
    draw(f) {
      const current = [...f.words].reverse().find((w) => w.started);
      const kick = current ? Math.exp(-current.age * 9) * f.params.amount * f.look.animation.intensity : 0;
      const placed = layout(f, f.unit * 82 * f.params.size);
      const hit = placed.find((p) => p.word.i === current?.i);
      for (const p of placed) {
        if (!p.word.started) continue;
        let dx = 0, dy = 0;
        if (hit && p !== hit) {
          const d = Math.hypot(p.x - hit.x, p.y - hit.y) || 1;
          dx = ((p.x - hit.x) / d) * kick * 42 * f.unit;
          dy = ((p.y - hit.y) / d) * kick * 42 * f.unit;
        }
        const s = p === hit ? 1.2 + kick * 0.45 : 0.9;
        at(f, p.x + dx, p.y + dy, () => { font(f, p.size); text(f, p.text, 0, 0, { color: colorFor(f, p.word) }); },
          p === hit ? -kick * 0.08 : 0, s);
      }
    },
  },
  {
    id: "rush", name: "Rush", category: "Dynamic", params: [size(), amount()],
    draw(f) {
      const dir = f.look.animation.direction;
      const vx = dir === "left" ? 1 : dir === "right" ? -1 : 0;
      const vy = dir === "up" ? 1 : dir === "down" ? -1 : 0;
      for (const p of layout(f, f.unit * 86 * f.params.size)) {
        if (!p.word.started) continue;
        const k = 1 - easeOut(p.word.in);
        const dist = k * f.w * 0.45 + f.exit * -f.w * 0.3;
        font(f, p.size);
        for (let g = 6; g >= 0; g--) {
          const d = dist + g * k * 70 * f.unit * f.params.amount;
          if (g && k < 0.02) continue;
          at(f, p.x + vx * d, p.y + vy * d, () => text(f, p.text, 0, 0, { color: colorFor(f, p.word), alpha: g ? 0.12 : 1 }),
            0, 1 + k * 0.6 * Math.abs(vx), 1, -0.24 - k * 0.5 * vx);
        }
      }
    },
  },
  {
    id: "elastic", name: "Elastic", category: "Dynamic", params: [size(), amount()],
    draw(f) {
      for (const p of layout(f, f.unit * 84 * f.params.size)) {
        if (!p.word.started) continue;
        font(f, p.size);
        let x = p.x - p.width / 2;
        [...p.text].forEach((c, i) => {
          const s = spring((p.word.age - i * 0.035) * f.look.animation.speed);
          const squash = 1 + (s - 1) * f.params.amount;
          font(f, p.size);
          const cw = f.ctx.measureText(c).width;
          const wave = Math.sin(f.clock * 4 - i * 0.7 - p.word.i) * 0.07 * f.params.amount * p.size;
          at(f, x + cw / 2, p.y + p.size / 2 + wave, () => text(f, c, 0, -p.size / 2, { color: colorFor(f, p.word) }),
            0, clamp(2 - squash, 0.3, 1.7), Math.max(0, squash));
          x += cw;
        });
      }
    },
  },
  {
    id: "stomp", name: "Stomp", category: "Dynamic", params: [size(), amount()],
    draw(f) {
      const started = f.words.filter((w) => w.started);
      const cur = started[started.length - 1];
      if (!cur) return;
      const slam = easeOut(cur.in);
      const shake = Math.exp(-cur.age * 12) * f.params.amount * f.look.animation.intensity * 22 * f.unit;
      f.ctx.save();
      f.ctx.translate(Math.sin(f.clock * 90) * shake, Math.cos(f.clock * 77) * shake);
      const big = (w: string, max: number) => { font(f, max); return Math.min(max, (max * f.w * 0.8) / Math.max(1, f.ctx.measureText(w).width)); };
      const prev = started[started.length - 2];
      const s = cur.text;
      const px = big(s, f.h * 0.36 * f.params.size);
      if (prev) {
        const ps = big(prev.text, f.h * 0.13 * f.params.size);
        font(f, ps);
        text(f, prev.text, f.w / 2, f.h / 2 - px * 0.62 - ps * 0.3, { color: colorFor(f, prev) });
      }
      const next = f.words[cur.i + 1];
      if (next) { font(f, f.h * 0.04); text(f, next.text, f.w / 2, f.h / 2 + px * 0.75, { color: f.look.palette.secondary }); }
      at(f, f.w / 2, f.h / 2, () => { font(f, px); text(f, s, 0, 0, { color: colorFor(f, cur) }); },
        (rand(cur.i + f.index * 13) - 0.5) * 0.12, 2.6 - 1.6 * slam);
      f.ctx.restore();
    },
  },
  {
    id: "torque", name: "Torque", category: "3D", params: [size(), tilt()],
    draw(f) {
      const placed = layout(f, f.unit * 80 * f.params.size);
      const twist = (1 - easeOut(f.enter)) * 0.5 * f.params.tilt - f.exit * 0.4 * f.params.tilt;
      at(f, f.w / 2, f.h / 2, () => {
        for (const p of placed) {
          if (!p.word.started) continue;
          const k = back(p.word.in);
          const side = p.word.i % 2 ? 1 : -1;
          at(f, p.x - f.w / 2, p.y - f.h / 2, () => { font(f, p.size); text(f, p.text, 0, 0, { color: colorFor(f, p.word) }); },
            side * ((1 - k) * 1.5 + 0.09) * f.params.tilt, 0.4 + 0.6 * k);
        }
      }, twist);
    },
  },
  {
    id: "echo", name: "Echo", category: "Dynamic", params: [size(), spread()],
    draw(f) {
      for (const p of layout(f, f.unit * 80 * f.params.size)) {
        if (!p.word.started) continue;
        font(f, p.size);
        if (p.word.active || p.word.age < 1.2) {
          for (let k = 4; k >= 1; k--) {
            const q = clamp(p.word.age * 1.3 - k * 0.12);
            if (q <= 0 || q >= 1) continue;
            at(f, p.x, p.y, () => {
              f.ctx.strokeStyle = f.look.palette.highlight;
              f.ctx.globalAlpha = (1 - q) * 0.8;
              f.ctx.textAlign = "center";
              f.ctx.textBaseline = "middle";
              f.ctx.lineWidth = 1.5 * f.unit;
              f.ctx.strokeText(p.text, 0, 0);
            }, 0, 1 + q * 1.1 * f.params.spread);
          }
        }
        text(f, p.text, p.x, p.y, { color: colorFor(f, p.word), alpha: easeOut(p.word.in) });
      }
    },
  },
];
