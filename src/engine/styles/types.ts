import type { Frame } from "../util";

export interface Param { key: "amount" | "size" | "tilt" | "spread"; min: number; max: number; step: number; value: number }
export type Distortion = "none" | "warp" | "fisheye" | "prism" | "ripple";

export interface StyleDef {
  id: string;
  name: string;
  category: "Minimal" | "Typography" | "Distortion" | "3D" | "Particles" | "Dynamic" | "Cinematic";
  params: Param[];
  distortion?: Distortion;
  /** Stays on screen between lines instead of clearing during instrumentals. */
  persistent?: boolean;
  draw(f: Frame): void;
}

export const size = (value = 1): Param => ({ key: "size", min: 0.5, max: 1.8, step: 0.05, value });
export const amount = (value = 1): Param => ({ key: "amount", min: 0, max: 2, step: 0.05, value });
export const tilt = (value = 1): Param => ({ key: "tilt", min: 0, max: 2, step: 0.05, value });
export const spread = (value = 1): Param => ({ key: "spread", min: 0.3, max: 2, step: 0.05, value });
