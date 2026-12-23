import { at, cased, clamp, colorFor, easeInOut, easeOut, font, layout, spring, text } from "../util";
import { amount, size, spread, tilt, type StyleDef } from "./types";

export const depth: StyleDef[] = [
  {
    id: "reel", name: "Reel", category: "3D", params: [size(), spread()],
    draw(f) {
      const roll = 1 - easeInOut(f.enter);
      const step = 0.42 * f.params.spread;
      const radius = f.h * 0.48;
      for (let d = -3; d <= 3; d++) {
        const line = f.lines[f.index + d];
        if (!line) continue;
        const a = (d + roll) * step;
        if (Math.abs(a) > 1.45) continue;
        const y = f.h / 2 + Math.sin(a) * radius, sy = Math.cos(a);
        if (d) {
          at(f, f.w / 2, y, () => {
            font(f, f.unit * 48 * f.params.size);
            text(f, cased(f, line.text), 0, 0, { color: f.look.palette.secondary, alpha: sy * 0.55 });
          }, 0, 0.75 + 0.25 * sy, sy);
        } else {
          at(f, 0, y, () => {
            for (const p of layout(f, f.unit * 66 * f.params.size, { cy: 0, maxHeight: radius * step * 1.2 })) {
              font(f, p.size);
              text(f, p.text, p.x, p.y, { color: colorFor(f, p.word) });
            }
          }, 0, 1, sy);
        }
      }
      f.ctx.fillStyle = f.look.palette.highlight;
      f.ctx.fillRect(f.w * 0.04, f.h / 2 - 3 * f.unit, f.w * 0.04, 6 * f.unit);
      f.ctx.fillRect(f.w * 0.92, f.h / 2 - 3 * f.unit, f.w * 0.04, 6 * f.unit);
    },
  },
  {
    id: "hinge", name: "Hinge", category: "3D", params: [size(), tilt()],
    draw(f) {
      for (const p of layout(f, f.unit * 84 * f.params.size)) {
        if (!p.word.started) continue;
        const swing = (1 - spring(p.word.age * 0.9 * f.look.animation.speed)) * f.params.tilt;
        const top = p.y - p.size / 2;
        at(f, p.x, top, () => {
          font(f, p.size);
          text(f, p.text, 0, p.size / 2, { color: colorFor(f, p.word), alpha: clamp(p.word.in * 2) });
        }, swing * 0.18, 1, Math.cos(clamp(swing, -1, 1) * 1.45), swing * 0.5);
        f.ctx.fillStyle = f.look.palette.secondary;
        f.ctx.globalAlpha = 0.5;
        f.ctx.fillRect(p.x - p.width / 2, top - 4 * f.unit, p.width, 2 * f.unit);
        f.ctx.globalAlpha = 1;
      }
    },
  },
  {
    id: "portal", name: "Portal", category: "3D", distortion: "ripple", params: [size(), amount()],
    draw(f) {
      const pal = f.look.palette;
      f.ctx.lineWidth = 3 * f.unit;
      for (let k = 0; k < 7; k++) {
        const z = (k / 7 + f.clock * 0.12) % 1;
        f.ctx.strokeStyle = k % 2 ? pal.highlight : pal.secondary;
        f.ctx.globalAlpha = 0.4 * (1 - z) * f.params.amount * 0.8;
        f.ctx.beginPath();
        f.ctx.ellipse(f.w / 2, f.h / 2, z * z * f.w * 0.7 + 4, z * z * f.h * 0.6 + 4, 0, 0, Math.PI * 2);
        f.ctx.stroke();
      }
      f.ctx.globalAlpha = 1;
      for (const p of layout(f, f.unit * 88 * f.params.size)) {
        if (!p.word.started) continue;
        const k = easeOut(p.word.in);
        const zoom = 1 + f.exit * 1.8;
        at(f, f.w / 2 + (p.x - f.w / 2) * k * zoom, f.h / 2 + (p.y - f.h / 2) * k * zoom, () => {
          font(f, p.size);
          text(f, p.text, 0, 0, { color: colorFor(f, p.word), alpha: k * (1 - f.exit) });
        }, 0, Math.max(0.02, k * zoom));
      }
    },
  },
  {
    id: "follow-focus", name: "Follow Focus", category: "Cinematic", params: [size(), amount()],
    draw(f) {
      const placed = layout(f, f.unit * 82 * f.params.size);
      const current = [...f.words].reverse().find((w) => w.started);
      const focus = placed.find((p) => p.word.i === current?.i) ?? placed[0];
      if (!focus) return;
      const pull = easeOut(current?.in ?? 0);
      for (const p of placed) {
        const dist = Math.abs(p.word.i - focus.word.i);
        const s = dist ? 1 - Math.min(0.3, dist * 0.07) : 1 + 0.14 * pull;
        at(f, p.x + (f.w / 2 - focus.x) * 0.25, p.y, () => {
          font(f, p.size);
          text(f, p.text, 0, 0, {
            color: colorFor(f, p.word),
            blur: Math.min(14, dist * 3.2 * f.params.amount) * f.unit || undefined,
            alpha: 1 - Math.min(0.6, dist * 0.14),
          });
        }, 0, s);
      }
    },
  },
];

