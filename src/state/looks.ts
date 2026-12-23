import { STYLES } from "../engine/styles";
import type { Look, Palette } from "../core/types";
import type { DisplayProfile, Switching } from "./store";

export function lookFor(base: Look, profile: DisplayProfile | undefined, palettes: Palette[]): Look {
  if (!profile) return base;
  return {
    ...base,
    styleId: profile.styleId ?? base.styleId,
    palette: palettes.find((p) => p.id === profile.paletteId) ?? base.palette,
    typography: profile.fontSize ? { ...base.typography, size: profile.fontSize } : base.typography,
  };
}

export function nextStyle(current: string, step: number, favorites: string[], s: Pick<Switching, "mode" | "favoritesOnly">, random = Math.random) {
  const pool = s.favoritesOnly && favorites.length ? STYLES.filter((x) => favorites.includes(x.id)) : STYLES;
  if (s.mode === "random") {
    const others = pool.filter((x) => x.id !== current);
    return (others[Math.floor(random() * others.length)] ?? pool[0]).id;
  }
  const i = pool.findIndex((x) => x.id === current);
  return pool[(((i < 0 ? 0 : i + step) % pool.length) + pool.length) % pool.length].id;
}
