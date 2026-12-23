import type { Animation, Glow, Look, Palette, Typography } from "./types";

const pal = (id: string, name: string, primary: string, secondary: string, highlight: string, background: string): Palette =>
  ({ id, name, primary, secondary, highlight, background, gradient: [highlight, secondary], builtin: true });

export const PALETTES: Palette[] = [
  pal("violet", "Violet", "#f5f5fa", "#9296a8", "#9b7cff", "#090a10"),
  pal("ember", "Ember", "#ff3b14", "#b5651d", "#ff7a1a", "#140b06"),
  pal("coral", "Coral", "#fdf6f5", "#7fb5cf", "#ff5459", "#10080a"),
  pal("lime", "Lime", "#f1ffd6", "#9b9ee8", "#b6f23c", "#0a0e05"),
  pal("lagoon", "Lagoon", "#e4fbff", "#ff94c2", "#3fd5f5", "#051016"),
  pal("gold", "Gold", "#fff6e0", "#c79a52", "#ffb33d", "#100c05"),
  pal("jade", "Jade", "#e2fff3", "#ffa9ea", "#22d69a", "#04100c"),
  pal("mono", "Mono", "#ffffff", "#8a8a8a", "#d8d8d8", "#000000"),
];

export const TYPOGRAPHY: Typography = {
  family: "Inter, 'Segoe UI', 'Helvetica Neue', Arial", weight: 800, size: 100, italic: false, textCase: "none",
  letterSpacing: -1, lineSpacing: 1.15, wordSpacing: 0, outline: 0, shadow: 8, opacity: 1, align: "center",
  highlightWord: true, minContrast: true, autoScale: true, maxWidth: 85, margin: 5,
};

export const ANIMATION: Animation = {
  speed: 1, transition: 0.35, intensity: 1, maxWords: 14, maxLines: 4, direction: "left", particles: true,
};

export const GLOW: Glow = { enabled: true, brightness: 100, width: 183, speed: 8, blur: 144, balance: "balanced", particles: 90 };

export const GLOW_PRESETS: { id: string; name: string; glow: Partial<Glow> }[] = [
  { id: "soft", name: "Soft Haze", glow: { brightness: 90, width: 230, speed: 4, blur: 190, particles: 20 } },
  { id: "flow", name: "Clear Flow", glow: { brightness: 110, width: 183, speed: 12, blur: 90, particles: 90 } },
  { id: "edge", name: "Edge Light", glow: { brightness: 160, width: 70, speed: 8, blur: 60, particles: 0 } },
];

export const DEFAULT_LOOK: Look = {
  styleId: "glide", palette: PALETTES[0], typography: TYPOGRAPHY, animation: ANIMATION, glow: GLOW,
  styleParams: {}, backgroundOpacity: 0,
};

export interface PresetConfig { id: string; name: string; styleId: string; paletteId: string; look: Look }

const preset = (id: string, name: string, styleId: string, palette: number, glow: Partial<Glow> = {}, typo: Partial<Typography> = {}): PresetConfig => ({
  id, name, styleId, paletteId: PALETTES[palette].id,
  look: { ...DEFAULT_LOOK, styleId, palette: PALETTES[palette], glow: { ...GLOW, ...glow }, typography: { ...TYPOGRAPHY, ...typo } },
});

export const DEFAULT_PRESETS: PresetConfig[] = [
  preset("default-calm", "Calm", "glide", 0, GLOW_PRESETS[0].glow),
  preset("default-punch", "Punch", "stomp", 1, GLOW_PRESETS[1].glow, { textCase: "lower" }),
  preset("default-night", "Night sky", "constellation", 4, GLOW_PRESETS[0].glow, { weight: 600 }),
  preset("default-print", "Print", "broadside", 5, { enabled: false }),
];
