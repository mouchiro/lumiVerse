import type { Palette } from "./types";

export type RGB = [number, number, number];

export function hexToRgb(hex: string): RGB {
  const h = hex.replace("#", "");
  const full = h.length === 3 ? [...h].map((c) => c + c).join("") : h.slice(0, 6);
  const n = parseInt(full, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export const rgbToHex = ([r, g, b]: RGB) =>
  "#" + [r, g, b].map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, "0")).join("");

export const isHex = (s: string) => /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(s);

export const rgba = (hex: string, a: number) => `rgba(${hexToRgb(hex).join(",")},${a})`;

export function mix(a: string, b: string, t: number): string {
  const x = hexToRgb(a), y = hexToRgb(b);
  return rgbToHex([0, 1, 2].map((i) => x[i] + (y[i] - x[i]) * t) as RGB);
}

function luminance(hex: string) {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a: string, b: string) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

export function ensureContrast(fg: string, bg: string, min = 4.5): string {
  if (contrast(fg, bg) >= min) return fg;
  const target = contrast("#ffffff", bg) > contrast("#000000", bg) ? "#ffffff" : "#000000";
  for (let t = 0.1; t < 1; t += 0.1) {
    const c = mix(fg, target, t);
    if (contrast(c, bg) >= min) return c;
  }
  return target;
}

export function rotateHue(hex: string, degrees: number): string {
  const [r, g, b] = hexToRgb(hex).map((v) => v / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  const l = (max + min) / 2;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  let h = 0;
  if (d) h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return hsl(h * 60 + degrees, s, l);
}

export function hsl(h: number, s: number, l: number): string {
  const k = (n: number) => (n + (((h % 360) + 360) % 360) / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
  return rgbToHex([f(0) * 255, f(8) * 255, f(4) * 255]);
}

/** Most frequent saturated colors of an image, from raw RGBA pixels. */
export function dominantColors(data: Uint8ClampedArray, count = 3): string[] {
  const bins = new Map<number, { n: number; r: number; g: number; b: number; score: number }>();
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 128) continue;
    const [r, g, b] = [data[i], data[i + 1], data[i + 2]];
    const key = ((r >> 5) << 6) | ((g >> 5) << 3) | (b >> 5);
    const bin = bins.get(key) ?? { n: 0, r: 0, g: 0, b: 0, score: 0 };
    bin.n++; bin.r += r; bin.g += g; bin.b += b;
    const sat = (Math.max(r, g, b) - Math.min(r, g, b)) / 255;
    bin.score += 0.2 + sat;
    bins.set(key, bin);
  }
  const out: string[] = [];
  for (const b of [...bins.values()].sort((x, y) => y.score - x.score)) {
    const hex = rgbToHex([b.r / b.n, b.g / b.n, b.b / b.n]);
    const rgb = hexToRgb(hex);
    if (out.every((o) => hexToRgb(o).reduce((s, v, i) => s + Math.abs(v - rgb[i]), 0) > 90)) out.push(hex);
    if (out.length === count) break;
  }
  return out;
}

export type ColorMode = "manual" | "artwork" | "wallpaper" | "dominant" | "complementary" | "random";

export function autoPalette(mode: ColorMode, colors: string[], base: Palette): Palette {
  const main = colors[0] ?? base.highlight;
  const background = mix(main, "#000000", 0.9);
  const bright = (c: string) => ensureContrast(c, background, 6);
  let primary = "#f7f6f2", secondary = bright(colors[1] ?? rotateHue(main, 40)), highlight = bright(main);
  if (mode === "dominant") { primary = bright(mix(main, "#ffffff", 0.7)); secondary = bright(mix(main, "#ffffff", 0.35)); }
  if (mode === "complementary") { secondary = bright(rotateHue(main, 180)); }
  return { ...base, primary, secondary, highlight, background, gradient: [highlight, secondary] };
}

export function backdropColor(look: { backdrop: string | null; backdropFollow: boolean; palette: Palette }): string | null {
  if (look.backdrop === null) return null;
  return look.backdropFollow ? mix(look.palette.highlight, "#000000", 0.76) : look.backdrop;
}

/** Outer edge first, center last. */
export function haloPalette(look: { haloColors: string[]; haloFollow: boolean; palette: Palette }): string[] {
  if (!look.haloFollow) return look.haloColors;
  const h = look.palette.highlight;
  return [mix(h, "#ffffff", 0.7), h, mix(h, "#000000", 0.45), mix(h, "#000000", 0.8)];
}
