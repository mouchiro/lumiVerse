import { mix, rgba } from "../../core/color";
import { at, back, cased, colorFor, easeOut, font, layout, rand, text } from "../util";
import { amount, size, spread, tilt, type StyleDef } from "./types";

const CUT_FONTS = ["Georgia, serif", "Impact, 'Arial Black', sans-serif", "'Courier New', monospace", "system-ui"];

export const typographic: StyleDef[] = [
  {
    id: "mosaic", name: "Mosaic", category: "Typography", params: [size(), spread()],
    draw(f) {
      const pal = f.look.palette;
      const fills = [pal.highlight, pal.secondary, pal.primary];
      for (const p of layout(f, f.unit * 76 * f.params.size, { maxWidth: f.w * 0.6 })) {
        if (!p.word.started) continue;
        const k = back(p.word.in);
        const pad = p.size * 0.16;
        const grow = 1 + (f.params.spread - 1) * 0.12;
        const fill = fills[(p.word.i + f.index) % 3];
        at(f, p.x * grow - (f.w / 2) * (grow - 1), p.y * grow - (f.h / 2) * (grow - 1), () => {
          f.ctx.fillStyle = fill;
          f.ctx.fillRect(-p.width / 2 - pad, -p.size * 0.56, p.width + pad * 2, p.size * 1.12);
          font(f, p.size);
          text(f, p.text, 0, 0, { color: pal.background });
        }, 0, k, p.word.active ? k * 1.06 : k);
      }
    },
  },
  {
    id: "clippings", name: "Clippings", category: "Typography", params: [size(), tilt()],
    draw(f) {
      const pal = f.look.palette;
      const papers = ["#f1ead8", "#fbfaf6", pal.highlight, "#1b1b1b"];
      for (const p of layout(f, f.unit * 72 * f.params.size, { maxWidth: f.w * 0.62 })) {
        if (!p.word.started) continue;
        const seed = f.index * 31 + p.word.i;
        const paper = papers[Math.floor(rand(seed) * 4)];
        const family = CUT_FONTS[Math.floor(rand(seed + 1) * 4)];
        const rot = (rand(seed + 2) - 0.5) * 0.22 * f.params.tilt;
        const drop = 1 + (1 - easeOut(p.word.in)) * 0.5;
        at(f, p.x, p.y, () => {
          f.ctx.fillStyle = paper;
          f.ctx.shadowColor = "rgba(0,0,0,0.5)";
          f.ctx.shadowBlur = 12 * f.unit;
          f.ctx.beginPath();
          const hw = p.width / 2 + p.size * 0.2, hh = p.size * 0.62;
          [[-1, -1], [0, -1], [1, -1], [1, 1], [0, 1], [-1, 1]].forEach(([x, y], k) => {
            f.ctx.lineTo(x * hw + (rand(seed + k) - 0.5) * p.size * 0.18, y * hh + (rand(seed + k + 9) - 0.5) * p.size * 0.2);
          });
          f.ctx.fill();
          f.ctx.shadowBlur = 0;
          font(f, p.size * 0.86, family);
          text(f, p.text, 0, 0, { color: paper === "#1b1b1b" ? "#fbfaf6" : "#111111" });
        }, rot, drop);
      }
    },
  },
  {
    id: "slant", name: "Slant", category: "Typography", params: [size(), tilt()],
    draw(f) {
      const angle = -0.11 * f.params.tilt;
      at(f, f.w / 2, f.h / 2, () => {
        for (const p of layout(f, f.unit * 90 * f.params.size, { maxWidth: f.w * 0.68 })) {
          const from = (p.row % 2 ? 1 : -1) * (1 - easeOut(p.word.in)) * f.w * 0.12;
          at(f, p.x - f.w / 2 + from, p.y - f.h / 2, () => {
            font(f, p.size);
            text(f, p.text, 0, 0, { color: colorFor(f, p.word), alpha: p.word.started ? 1 : 0.18 });
          }, 0, 1, 1, -0.22 * f.params.tilt);
        }
      }, angle);
    },
  },
  {
    id: "silver-type", name: "Silver Type", category: "Typography", params: [size(), amount()],
    draw(f) {
      const pal = f.look.palette;
      for (const p of layout(f, f.unit * 96 * f.params.size)) {
        const shine = ((f.clock * 0.35 * f.params.amount) % 1.6) - 0.3;
        const g = f.ctx.createLinearGradient(0, p.y - p.size / 2, 0, p.y + p.size / 2);
        const tone = p.word.active ? pal.highlight : "#c9ced8";
        g.addColorStop(0, "#ffffff");
        g.addColorStop(0.48, tone);
        g.addColorStop(0.52, mix(tone, "#1a1d24", 0.6));
        g.addColorStop(1, "#eef1f6");
        font(f, p.size);
        text(f, p.text, p.x, p.y, { color: g, alpha: p.word.started ? easeOut(p.word.in) : 0.15 });
        const x = shine * f.w;
        f.ctx.save();
        f.ctx.beginPath();
        f.ctx.rect(x, 0, 28 * f.unit, f.h);
        f.ctx.clip();
        if (p.word.started) text(f, p.text, p.x, p.y, { color: "#ffffff" });
        f.ctx.restore();
      }
    },
  },
  {
    id: "flex", name: "Flex", category: "Typography", params: [size(), amount()],
    draw(f) {
      const words = f.words.filter((w) => w.started).slice(-f.look.animation.maxLines);
      if (!words.length) return;
      const box = f.w * 0.56 * f.params.size;
      const sizes = words.map((w) => {
        font(f, 100);
        return Math.min(f.h * 0.34, (box / Math.max(1, f.ctx.measureText(cased(f, w.text)).width)) * 100);
      });
      const total = sizes.reduce((a, s) => a + s * 0.92, 0);
      const fit = Math.min(1, (f.h * 0.82) / total);
      let y = f.h / 2 - (total * fit) / 2;
      words.forEach((w, i) => {
        const s = sizes[i] * fit;
        font(f, s);
        const s0 = cased(f, w.text);
        const stretch = (box * fit) / Math.max(1, f.ctx.measureText(s0).width);
        const k = back(w.in);
        const squeeze = 1 + (1 - w.sung) * 0.12 * f.params.amount;
        at(f, f.w / 2, y + s * 0.46, () => text(f, s0, 0, 0, { color: colorFor(f, w) }), 0,
          Math.min(stretch, 2.2) * k * squeeze, k / squeeze);
        y += s * 0.92;
      });
    },
  },
  {
    id: "broadside", name: "Broadside", category: "Typography", params: [size(), amount()],
    draw(f) {
      const pal = f.look.palette;
      const word = [...f.words].reverse().find((w) => w.started) ?? f.words[0];
      const left = f.w * 0.07, width = f.w * 0.86;
      f.ctx.fillStyle = pal.secondary;
      for (const y of [0.16, 0.175, 0.83]) f.ctx.fillRect(left, f.h * y, width * easeOut(f.enter), 2 * f.unit * (1 + f.params.amount));
      font(f, f.unit * 30, "Georgia, serif", 700);
      text(f, cased(f, f.line.text), f.w / 2, f.h * 0.89, { color: pal.secondary });
      const s = cased(f, word.text).toLocaleUpperCase();
      const family = "Impact, 'Arial Narrow', 'Arial Black', sans-serif";
      font(f, 200, family);
      const px = Math.min(f.h * 0.56, (200 * width) / Math.max(1, f.ctx.measureText(s).width)) * f.params.size;
      font(f, px, family);
      at(f, f.w / 2, f.h * 0.5, () => text(f, s, 0, 0, { color: word.active ? pal.highlight : pal.primary }), 0, 1, back(word.in));
    },
  },
  {
    id: "storyboard", name: "Storyboard", category: "Cinematic", params: [size(), spread()],
    draw(f) {
      const pal = f.look.palette;
      const pw = f.w * 0.52, ph = f.h * 0.62, step = pw * 1.08 * f.params.spread;
      const slide = (1 - easeOut(f.enter)) * step;
      for (let d = -1; d <= 1; d++) {
        const line = f.lines[f.index + d];
        if (!line) continue;
        const cx = f.w / 2 + d * step + slide;
        f.ctx.save();
        f.ctx.strokeStyle = d ? rgba(pal.secondary, 0.35) : pal.highlight;
        f.ctx.lineWidth = 3 * f.unit;
        f.ctx.strokeRect(cx - pw / 2, f.h / 2 - ph / 2, pw, ph);
        font(f, f.unit * 20, "'Courier New', monospace", 700);
        text(f, `${String(f.index + d + 1).padStart(2, "0")} / ${f.lines.length}`, cx - pw / 2, f.h / 2 + ph / 2 + 24 * f.unit, { align: "left", color: pal.secondary });
        if (d) { font(f, f.unit * 30 * f.params.size); text(f, cased(f, line.text), cx, f.h / 2, { color: pal.secondary, alpha: 0.4 }); }
        f.ctx.restore();
      }
      for (const p of layout(f, f.unit * 62 * f.params.size, { maxWidth: pw * 0.86, maxHeight: ph * 0.8 })) {
        font(f, p.size);
        text(f, p.text, p.x + slide, p.y, { color: colorFor(f, p.word), alpha: p.word.started ? 1 : 0.15 });
      }
    },
  },
];
