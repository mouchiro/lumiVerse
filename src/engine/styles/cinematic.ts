import { at, cased, colorFor, easeInOut, easeOut, font, layout, text } from "../util";
import { amount, size, type StyleDef } from "./types";

export const cinematic: StyleDef[] = [
  {
    id: "cutscene", name: "Cutscene", category: "Cinematic", params: [size(), amount()],
    draw(f) {
      const bar = f.h * 0.12 * f.params.amount;
      f.ctx.fillStyle = "#000000";
      f.ctx.fillRect(0, 0, f.w, bar);
      f.ctx.fillRect(0, f.h - bar, f.w, bar);
      const zoom = 1 + Math.min(0.14, (f.t - f.line.start) * 0.018);
      at(f, f.w / 2, f.h * 0.68, () => {
        for (const p of layout(f, f.unit * 54 * f.params.size, { cy: 0, maxHeight: f.h * 0.3 })) {
          font(f, p.size);
          text(f, p.text, p.x - f.w / 2, p.y, { color: colorFor(f, p.word), alpha: f.enter * (1 - f.exit) });
        }
      }, 0, zoom);
      const next = f.lines[f.index + 1];
      if (next) { font(f, f.unit * 24); text(f, cased(f, next.text), f.w / 2, f.h - bar - 26 * f.unit, { color: f.look.palette.secondary, alpha: 0.35 }); }
    },
  },
  {
    id: "iris", name: "Iris", category: "Cinematic", params: [size(), amount()],
    draw(f) {
      const open = easeInOut(f.enter) * (1 - easeOut(f.exit));
      const r = Math.hypot(f.w, f.h) * 0.45 * open;
      f.ctx.save();
      f.ctx.beginPath();
      f.ctx.arc(f.w / 2, f.h / 2, Math.max(1, r), 0, Math.PI * 2);
      f.ctx.clip();
      for (const p of layout(f, f.unit * 86 * f.params.size)) {
        font(f, p.size);
        text(f, p.text, p.x, p.y, { color: colorFor(f, p.word), alpha: p.word.started ? 1 : 0.25 });
      }
      f.ctx.restore();
      if (open < 0.98) {
        f.ctx.strokeStyle = f.look.palette.highlight;
        f.ctx.lineWidth = 5 * f.unit * f.params.amount;
        f.ctx.beginPath();
        f.ctx.arc(f.w / 2, f.h / 2, Math.max(1, r), 0, Math.PI * 2);
        f.ctx.stroke();
      }
    },
  },
];
