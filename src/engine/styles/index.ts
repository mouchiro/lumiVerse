import { cinematic } from "./cinematic";
import { depth } from "./depth";
import { dynamic } from "./dynamic";
import { extra } from "./extra";
import { minimal } from "./minimal";
import { typographic } from "./typographic";
import { visual } from "./visual";
import type { StyleDef } from "./types";

const ORDER = [
  "mosaic", "warp", "constellation", "torque", "clippings", "visual", "slant",
  "recoil", "glide", "echo", "rush", "script", "scatter", "elastic", "flex", "iris", "prism",
  "broadside", "highlighter", "cutscene", "reel", "stomp", "fisheye", "follow-focus", "hinge", "typeset",   "color-block", "orbit", "page", "tower", "duo", "relief", "starfield",
];

const all = [...minimal, ...typographic, ...dynamic, ...visual, ...depth, ...cinematic, ...extra];

export const STYLES: StyleDef[] = ORDER.map((id) => all.find((s) => s.id === id)!);
export const CATEGORIES = ["Minimal", "Typography", "Distortion", "3D", "Particles", "Dynamic", "Cinematic"] as const;
export const styleById = (id: string) => STYLES.find((s) => s.id === id) ?? STYLES.find((s) => s.id === "glide")!;

export function paramsFor(style: StyleDef, overrides: Record<string, number> = {}) {
  return Object.fromEntries(style.params.map((p) => [p.key, overrides[p.key] ?? p.value]));
}
export type { StyleDef };
