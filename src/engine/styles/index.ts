import { cinematic } from "./cinematic";
import { depth } from "./depth";
import { dynamic } from "./dynamic";
import { minimal } from "./minimal";
import { typographic } from "./typographic";
import { visual } from "./visual";
import type { StyleDef } from "./types";

const ORDER = [
  "ship", "mosaic", "warp", "fisheye-visual", "constellation", "torque", "clippings", "storyboard", "visual", "slant",
  "recoil", "glide", "echo", "rush", "silver-type", "script", "scatter", "elastic", "flex", "iris", "prism",
  "broadside", "highlighter", "cutscene", "reel", "stomp", "fisheye", "follow-focus", "hinge", "typeset", "portal",
];

const all = [...minimal, ...typographic, ...dynamic, ...visual, ...depth, ...cinematic];

export const STYLES: StyleDef[] = ORDER.map((id) => all.find((s) => s.id === id)!);
export const CATEGORIES = ["Minimal", "Typography", "Distortion", "3D", "Particles", "Dynamic", "Cinematic"] as const;
export const styleById = (id: string) => STYLES.find((s) => s.id === id) ?? STYLES[0];

export function paramsFor(style: StyleDef, overrides: Record<string, number> = {}) {
  return Object.fromEntries(style.params.map((p) => [p.key, overrides[p.key] ?? p.value]));
}
export type { StyleDef };
