import { at, cased, clamp, colorFor, easeInOut, easeOut, font, layout, text } from "../util";
import { amount, size, spread, type StyleDef } from "./types";

export const minimal: StyleDef[] = [
  {
    id: "glide", name: "Glide", category: "Minimal", params: [size(), spread()],
    draw(f) {
      const base = f.unit * 62 * f.params.size;
      const gap = base * 1.9 * f.params.spread;
      const slide = (1 - easeInOut(f.enter)) * gap;
      const reach = Math.floor((f.look.animation.maxLines - 1) / 2) + 1;
      for (let d = -reach; d <= reach; d++) {
        const line = f.lines[f.index + d];
        if (!line || d === 0) continue;
        font(f, base * 0.62);
        text(f, cased(f, line.text), f.w / 2, f.h / 2 + d * gap + slide + Math.sign(d) * base * 0.5,
          { color: f.look.palette.secondary, alpha: 0.5 / Math.abs(d) });
      }
      for (const p of layout(f, base, { cy: f.h / 2 + slide, maxHeight: gap * 1.4 }))
        { font(f, p.size); text(f, p.text, p.x, p.y, { color: colorFor(f, p.word), alpha: f.enter }); }
    },
  },
  {
    id: "highlighter", name: "Highlighter", category: "Minimal", params: [size(), amount()],
    draw(f) {
      for (const p of layout(f, f.unit * 78 * f.params.size)) {
        const sweep = easeOut(p.word.sung * 1.4);
        if (p.word.started) {
          const pad = p.size * 0.12;
          f.ctx.save();
          f.ctx.fillStyle = f.look.palette.highlight;
          f.ctx.globalAlpha = p.word.active ? 0.95 : 0.3 * f.params.amount;
          f.ctx.translate(p.x - p.width / 2 - pad, p.y);
          f.ctx.rotate(-0.008);
          f.ctx.fillRect(0, -p.size * 0.52, (p.width + pad * 2) * sweep, p.size * 1.04);
          f.ctx.restore();
        }
        font(f, p.size);
        text(f, p.text, p.x, p.y, { color: p.word.active && sweep > 0.5 ? f.look.palette.background : f.look.palette.primary, alpha: f.enter });
      }
    },
  },
  {
    id: "script", name: "Script", category: "Minimal", params: [size(1.1), amount()],
    draw(f) {
      const family = "'Segoe Script', 'Snell Roundhand', 'Brush Script MT', cursive";
      for (const p of layout(f, f.unit * 82 * f.params.size, { family })) {
        const y = p.y + Math.sin(p.x / 140 + f.clock) * 4 * f.params.amount * f.unit;
        font(f, p.size, family, 500);
        text(f, p.text, p.x, y, { color: f.look.palette.secondary, alpha: 0.14 });
        f.ctx.save();
        f.ctx.beginPath();
        f.ctx.rect(p.x - p.width / 2 - p.size * 0.2, y - p.size, (p.width + p.size * 0.4) * p.word.sung, p.size * 2);
        f.ctx.clip();
        text(f, p.text, p.x, y, { color: colorFor(f, p.word) });
        f.ctx.restore();
      }
    },
  },
  {
    id: "typeset", name: "Typeset", category: "Minimal", params: [size(0.95), amount()],
    draw(f) {
      const family = "'Cascadia Mono', 'SF Mono', Consolas, monospace";
      let caret: { x: number; y: number; h: number } | null = null;
      for (const p of layout(f, f.unit * 64 * f.params.size, { family, align: "left" })) {
        if (!p.word.started) continue;
        const chars = Math.ceil(p.text.length * clamp(p.word.sung * 1.5));
        const shown = p.text.slice(0, chars);
        font(f, p.size, family);
        const left = p.x - p.width / 2;
        text(f, shown, left, p.y, { align: "left", color: colorFor(f, p.word) });
        caret = { x: left + f.ctx.measureText(shown).width + 6 * f.unit, y: p.y, h: p.size };
      }
      if (caret && (f.clock * 2) % 2 < 1.2)
        at(f, caret.x, caret.y, () => {
          f.ctx.fillStyle = f.look.palette.highlight;
          f.ctx.fillRect(0, -caret!.h / 2, caret!.h * 0.1 * (0.5 + f.params.amount / 2), caret!.h);
        });
    },
  },
];
