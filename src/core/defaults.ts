import type { Animation, Glow, Look, Palette, Typography } from "./types";

const pal = (id: string, name: string, primary: string, secondary: string, highlight: string, background: string): Palette =>
  ({ id, name, primary, secondary, highlight, background, gradient: [highlight, secondary], builtin: true });

export const PALETTES: Palette[] = [
  pal("sauge", "Sauge", "#f4f6f1", "#9a9e96", "#dcf5c8", "#0b0c0b"),
  pal("ember", "Ember", "#ff3b14", "#b5651d", "#ff7a1a", "#140b06"),
  pal("coral", "Coral", "#fdf6f5", "#7fb5cf", "#ff5459", "#10080a"),
  pal("lime", "Lime", "#f1ffd6", "#9b9ee8", "#b6f23c", "#0a0e05"),
  pal("lagoon", "Lagoon", "#e4fbff", "#ff94c2", "#3fd5f5", "#051016"),
  pal("gold", "Gold", "#fff6e0", "#c79a52", "#ffb33d", "#100c05"),
  pal("jade", "Jade", "#e2fff3", "#ffa9ea", "#22d69a", "#04100c"),
  pal("mono", "Mono", "#ffffff", "#8a8a8a", "#d8d8d8", "#000000"),
  pal("cyan", "Cyan", "#e8f6ff", "#f59ac8", "#4fd8f7", "#041217"),
  pal("blue", "Blue", "#cfe0ee", "#8fb8d8", "#7fa6ff", "#070c18"),
  pal("red", "Red", "#ffe3e8", "#7fa9c4", "#ff5470", "#17060a"),
  pal("orange", "Orange", "#e8c08a", "#d9b98c", "#ff6a3d", "#170903"),
  pal("yellow", "Yellow", "#fbf9d8", "#a9b8a0", "#e6e62e", "#121204"),
  pal("orchid", "Orchid", "#f7eaff", "#63e6e6", "#d63ce6", "#140818"),
  pal("green", "Green", "#e3f2df", "#9fb89a", "#8fd97a", "#081008"),
  pal("magenta", "Magenta", "#fff0fa", "#8fd0c4", "#ff4fc8", "#180412"),
  pal("sunset", "Sunset", "#efe0b6", "#c98a3c", "#eeb845", "#3b0031"),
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
  { id: "aura", name: "Aura", glow: { enabled: true, brightness: 135, width: 300, speed: 6, blur: 200, particles: 0 } },
  { id: "soft", name: "Soft Haze", glow: { brightness: 90, width: 230, speed: 4, blur: 190, particles: 20 } },
  { id: "flow", name: "Clear Flow", glow: { brightness: 110, width: 183, speed: 12, blur: 90, particles: 90 } },
  { id: "edge", name: "Edge Light", glow: { brightness: 160, width: 70, speed: 8, blur: 60, particles: 0 } },
];

export const HALO_COLORS = ["#f4ecd0", "#e3aa00", "#b30f00", "#3b0031"];

export const DEFAULT_LOOK: Look = {
  styleId: "glide", palette: PALETTES[0], typography: TYPOGRAPHY, animation: ANIMATION, glow: GLOW,
  styleParams: {}, backgroundOpacity: 0, backdrop: null, backdropFollow: true, halo: false, haloColors: HALO_COLORS, haloFollow: true, grain: 0,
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
