import type { Look } from "./types";

export const EFFECTS = ["static", "breath", "wave", "cycle", "chase"] as const;
export type Effect = (typeof EFFECTS)[number];

export interface LightSettings { motion: Effect; colors: string[]; speed: number; brightness: number; off: string[]; pcOn: boolean; roomOn: boolean; pcFollow: boolean; pauseOthers: boolean }
export const DEFAULT_LIGHTS: LightSettings = { motion: "static", colors: ["#dcf5c8", "#3b82f6", "#ff7a1a"], speed: 30, brightness: 80, off: [], pcOn: true, roomOn: true, pcFollow: true, pauseOthers: false };

/** How the room moves for each family of lyric styles. */
const ROOM_EFFECTS: Record<string, Effect> = {
  Minimal: "breath", Typography: "static", Distortion: "chase", "3D": "wave", Particles: "wave", Dynamic: "chase", Cinematic: "breath",
};

/** Lyrics, secondary and current word, in the order the palette editor lists them. */
export function ledColors({ palette }: Look): string[] {
  return [palette.primary, palette.secondary, palette.highlight];
}

export function roomAmbience(look: Look, category: string, motion: Effect): { effect: Effect; colors: string[] } {
  const effect = motion === "static" ? "static" : (ROOM_EFFECTS[category] ?? "breath");
  return { effect, colors: ledColors(look) };
}

export function lightsConfig(s: LightSettings, look: Look, category: string) {
  return {
    pc: { on: s.pcOn, effect: s.motion, colors: s.pcFollow ? ledColors(look) : s.colors },
    room: { on: s.roomOn, ...roomAmbience(look, category, s.motion) },
    speed: s.speed, brightness: s.brightness, off: s.off,
  };
}
