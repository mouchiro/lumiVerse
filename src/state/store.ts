import { DEFAULT_LIGHTS, type LightSettings } from "../core/lights";
import { STYLES } from "../engine/styles";
import { create } from "zustand";
import { ANIMATION, DEFAULT_LOOK, DEFAULT_PRESETS, GLOW, PALETTES, TYPOGRAPHY, type PresetConfig } from "../core/defaults";
import { isHex, type ColorMode } from "../core/color";
import { trackKey } from "../core/providers";
import { toJson, parseJson } from "../core/parsers";
import type { Look, LyricFormat, Lyrics, Palette, Playback } from "../core/types";
import { db, displays, type Display, type Row } from "../platform";

export interface Bounds { x: number; y: number; width: number; height: number }
export interface DisplayProfile { enabled: boolean; styleId: string | null; paletteId: string | null; fontSize: number | null; bounds: Bounds }

export interface Switching {
  mode: "off" | "sequential" | "random";
  every: "song" | "lines";
  lines: number;
  favoritesOnly: boolean;
  transition: "fade" | "zoom" | "slide";
}

export interface Shortcut { keys: string; enabled: boolean }
export const SHORTCUT_DEFAULTS = {
  toggle_lyrics: "Ctrl+Shift+L", next_style: "Ctrl+Shift+Right", previous_style: "Ctrl+Shift+Left",
  toggle_glow: "Ctrl+Shift+G",
  lyrics_earlier: "Ctrl+Shift+Up", lyrics_later: "Ctrl+Shift+Down", open_settings: "Ctrl+Shift+S", toggle_fullscreen: "F11", hide_window: "Escape",
};
export type Action = keyof typeof SHORTCUT_DEFAULTS;

export interface Settings {
  lang: "en" | "fr";
  theme: "dark" | "black" | "light";
  onboarded: boolean;
  look: Look;
  lights: LightSettings;
  colorMode: ColorMode;
  switching: Switching;
  onlineLyrics: boolean;
  offsets: Record<string, number>;
  /** Seconds applied to every song, positive delays. */
  globalOffset: number;
  guessWords: boolean; playerView: "wordly" | "liner";
  songPresets: Record<string, string>;
  autoLoadPresets: boolean;
  preferredSource: string | null;
  disabledSources: string[];
  displayMode: "single" | "all" | "custom";
  singleDisplay: string | null;
  overlay: { visible: boolean; clickThrough: boolean; alwaysOnTop: boolean; desktop: boolean; hideWhenIdle: boolean; fullscreen: boolean };
  performance: { gpu: boolean; fps: number; quality: number; energySaver: boolean; background: boolean };
  closeToTray: boolean;
  autoUpdate: boolean;
  restoreSession: boolean;
  shortcuts: Record<Action, Shortcut>;
  lastPage: string;
  recent: { title: string; artist: string }[];
  recentPresets: string[];
}

export const DEFAULT_SETTINGS: Settings = {
  lang: navigator.language.startsWith("fr") ? "fr" : "en",
  theme: "dark", onboarded: false, look: DEFAULT_LOOK, lights: DEFAULT_LIGHTS, colorMode: "manual",
  switching: { mode: "off", every: "song", lines: 8, favoritesOnly: false, transition: "fade" },
  onlineLyrics: true, offsets: {}, globalOffset: 0, guessWords: false, playerView: "liner", songPresets: {}, autoLoadPresets: true,
  preferredSource: null, disabledSources: [],
  displayMode: "single", singleDisplay: null,
  overlay: { visible: false, clickThrough: true, alwaysOnTop: true, desktop: false, hideWhenIdle: true, fullscreen: false },
  performance: { gpu: true, fps: 60, quality: 1, energySaver: false, background: true },
  closeToTray: true, autoUpdate: true, restoreSession: true,
  shortcuts: Object.fromEntries(Object.entries(SHORTCUT_DEFAULTS).map(([k, keys]) => [k, { keys, enabled: true }])) as Settings["shortcuts"],
  lastPage: "now", recent: [], recentPresets: [],
};

export const DEFAULT_BOUNDS: Bounds = { x: 0.1, y: 0.55, width: 0.8, height: 0.4 };
export const DEFAULT_PROFILE: DisplayProfile = { enabled: true, styleId: null, paletteId: null, fontSize: null, bounds: DEFAULT_BOUNDS };

/** Keeps stored values only when their type matches the default, so damaged data cannot break the app. */
export function validate<T>(fallback: T, stored: unknown): T {
  if (stored === undefined) return fallback;
  if (fallback === null) return (typeof stored === "string" || stored === null ? stored : fallback) as T;
  if (Array.isArray(fallback)) return (Array.isArray(stored) ? stored : fallback) as T;
  if (typeof fallback === "object") {
    if (typeof stored !== "object" || stored === null || Array.isArray(stored)) return fallback;
    const out: Row = { ...(stored as Row) };
    for (const [k, v] of Object.entries(fallback as Row)) out[k] = validate(v, (stored as Row)[k]);
    return out as T;
  }
  return typeof stored === typeof fallback ? (stored as T) : fallback;
}

export const paletteFromRow = (r: Row): Palette | null => {
  const colors = [r.primary_color, r.secondary_color, r.highlight_color, r.background_color];
  if (!colors.every((c) => typeof c === "string" && isHex(c))) return null;
  let gradient: string[] = [];
  try { gradient = JSON.parse(r.gradient).filter(isHex); } catch { /* falls back below */ }
  return { id: r.id, name: r.name, primary: colors[0], secondary: colors[1], highlight: colors[2], background: colors[3], gradient: gradient.length ? gradient : [colors[2], colors[1]] };
};
export const paletteToRow = (p: Palette): Row => ({
  id: p.id, name: p.name, primary_color: p.primary, secondary_color: p.secondary, highlight_color: p.highlight,
  background_color: p.background, gradient: JSON.stringify(p.gradient), created_at: Math.floor(Date.now() / 1000),
});

export const presetFromRow = (r: Row): PresetConfig | null => {
  try {
    return { id: r.id, name: r.name, styleId: r.style_id, paletteId: r.palette_id ?? "", look: validate(DEFAULT_LOOK, JSON.parse(r.configuration)) };
  } catch { return null; }
};
export const presetToRow = (p: PresetConfig): Row => ({
  id: p.id, name: p.name, style_id: p.styleId, palette_id: p.paletteId, configuration: JSON.stringify(p.look), created_at: Math.floor(Date.now() / 1000),
});

export interface SavedLyrics { id: string; title: string; artist: string; duration: number; format: LyricFormat; source: string; content: string }

export const lyricsFromRow = (r: Row): SavedLyrics => ({ id: r.id, title: r.track_title, artist: r.artist, duration: r.duration, format: r.format, source: r.source, content: r.content });

export const PALETTE_LIMIT = 20;
export const uid = () => crypto.randomUUID();

export interface State {
  ready: boolean;
  settings: Settings;
  palettes: Palette[];
  presets: PresetConfig[];
  library: SavedLyrics[];
  favorites: string[];
  profiles: Record<string, DisplayProfile>;
  monitors: Display[];
  playback: Playback | null;
  lyrics: Lyrics | null;
  lyricsStatus: "idle" | "loading" | "found" | "missing";
  lyricsSource: string;
  page: string;
  error: string | null;
  load(): Promise<void>;
  set(patch: Partial<Settings>): void;
  setLook(patch: Partial<Look>): void;
  setTypography(patch: Partial<Look["typography"]>): void;
  setAnimation(patch: Partial<Look["animation"]>): void;
  setGlow(patch: Partial<Look["glow"]>): void;
  go(page: string): void;
  fail(message: unknown): void;
  savePalette(p: Palette): Promise<boolean>;
  deletePalette(id: string): Promise<void>;
  savePreset(p: PresetConfig): Promise<void>;
  deletePreset(id: string): Promise<void>;
  applyPreset(id: string): void;
  restoreDefaultPresets(): Promise<void>;
  toggleFavorite(styleId: string): Promise<void>;
  saveProfile(displayId: string, patch: Partial<DisplayProfile>): Promise<void>;
  saveLyrics(lyrics: Lyrics, meta: { title: string; artist: string; duration: number; format: LyricFormat; source: string }): Promise<void>;
  deleteLyrics(id: string): Promise<void>;
  clearCache(): Promise<void>;
  reset(): Promise<void>;
  backup(): Promise<string>;
  restore(json: string): Promise<void>;
}

const TABLES = ["settings", "palettes", "presets", "lyrics", "favorites", "display_profiles"] as const;
let saveTimer: ReturnType<typeof setTimeout> | undefined;

export const useStore = create<State>((set, get) => {
  const persist = () => {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      db.put("settings", { key: "app", value: JSON.stringify(get().settings) }).catch(get().fail);
    }, 250);
  };
  const guard = async (work: () => Promise<void>) => {
    try { await work(); } catch (e) { get().fail(e); }
  };

  return {
    ready: false, settings: DEFAULT_SETTINGS, palettes: PALETTES, presets: [], library: [], favorites: [], profiles: {},
    monitors: [], playback: null, lyrics: null, lyricsStatus: "idle", lyricsSource: "", page: "now", error: null,

    fail(message) {
      console.error(message);
      set({ error: String(message instanceof Error ? message.message : message) });
    },

    load: () => guard(async () => {
      const [rows, palettes, presets, lyrics, favorites, profiles, monitors] = await Promise.all([
        ...TABLES.map((t) => db.list(t)), displays(),
      ]) as [Row[], Row[], Row[], Row[], Row[], Row[], Display[]];
      let settings = DEFAULT_SETTINGS;
      const raw = rows.find((r) => r.key === "app")?.value;
      if (raw) {
        try { settings = validate(DEFAULT_SETTINGS, JSON.parse(raw)); } catch (e) { get().fail(e); }
      }
      // Styles can be removed between versions.
      if (!STYLES.some((s) => s.id === settings.look.styleId)) settings = { ...settings, look: { ...settings.look, styleId: "glide" } };
      let stored = presets.map(presetFromRow).filter(Boolean) as PresetConfig[];
      if (!rows.some((r) => r.key === "seeded")) {
        stored = DEFAULT_PRESETS;
        await Promise.all(stored.map((p) => db.put("presets", presetToRow(p))));
        await db.put("settings", { key: "seeded", value: "1" });
      }
      const parsedProfiles: Record<string, DisplayProfile> = {};
      for (const r of profiles) {
        try { parsedProfiles[r.display_id] = validate(DEFAULT_PROFILE, JSON.parse(r.configuration)); } catch { /* ignored */ }
      }
      set({
        ready: true, settings, monitors,
        palettes: [...PALETTES, ...(palettes.map(paletteFromRow).filter(Boolean) as Palette[])],
        presets: stored,
        library: lyrics.map(lyricsFromRow),
        favorites: favorites.filter((f) => f.type === "style" && STYLES.some((s) => s.id === f.item_id)).map((f) => f.item_id),
        profiles: parsedProfiles,
        page: settings.restoreSession ? settings.lastPage : "now",
      });
    }),

    set(patch) { set({ settings: { ...get().settings, ...patch } }); persist(); },
    setLook(patch) { get().set({ look: { ...get().settings.look, ...patch } }); },
    setTypography(patch) { get().setLook({ typography: { ...get().settings.look.typography, ...patch } }); },
    setAnimation(patch) { get().setLook({ animation: { ...get().settings.look.animation, ...patch } }); },
    setGlow(patch) { get().setLook({ glow: { ...get().settings.look.glow, ...patch } }); },
    go(page) { set({ page }); get().set({ lastPage: page }); },

    async savePalette(p) {
      const custom = get().palettes.filter((x) => !x.builtin);
      const exists = custom.some((x) => x.id === p.id);
      if (!exists && custom.length >= PALETTE_LIMIT) return false;
      await guard(async () => {
        const next = { ...p, builtin: false };
        await db.put("palettes", paletteToRow(next));
        set({ palettes: exists ? get().palettes.map((x) => (x.id === p.id ? next : x)) : [...get().palettes, next] });
      });
      return true;
    },
    deletePalette: (id) => guard(async () => {
      await db.remove("palettes", id);
      set({ palettes: get().palettes.filter((p) => p.id !== id) });
    }),

    savePreset: (p) => guard(async () => {
      await db.put("presets", presetToRow(p));
      const all = get().presets;
      set({ presets: all.some((x) => x.id === p.id) ? all.map((x) => (x.id === p.id ? p : x)) : [...all, p] });
    }),
    deletePreset: (id) => guard(async () => {
      await db.remove("presets", id);
      const songPresets = Object.fromEntries(Object.entries(get().settings.songPresets).filter(([, v]) => v !== id));
      set({ presets: get().presets.filter((p) => p.id !== id) });
      get().set({ songPresets });
    }),
    applyPreset(id) {
      const p = get().presets.find((x) => x.id === id);
      if (p) get().set({ look: p.look, colorMode: "manual", recentPresets: [id, ...get().settings.recentPresets.filter((x) => x !== id)].slice(0, 4) });
    },
    restoreDefaultPresets: () => guard(async () => {
      for (const p of DEFAULT_PRESETS) await get().savePreset(p);
    }),

    toggleFavorite: (styleId) => guard(async () => {
      const has = get().favorites.includes(styleId);
      const id = `style:${styleId}`;
      if (has) await db.remove("favorites", id);
      else await db.put("favorites", { id, type: "style", item_id: styleId });
      set({ favorites: has ? get().favorites.filter((f) => f !== styleId) : [...get().favorites, styleId] });
    }),

    saveProfile: (displayId, patch) => guard(async () => {
      const next = { ...DEFAULT_PROFILE, ...get().profiles[displayId], ...patch };
      set({ profiles: { ...get().profiles, [displayId]: next } });
      await db.put("display_profiles", { id: displayId, display_id: displayId, configuration: JSON.stringify(next) });
    }),

    saveLyrics: (lyrics, meta) => guard(async () => {
      const id = trackKey(meta);
      const row = { id, track_title: meta.title, artist: meta.artist, duration: meta.duration, format: meta.format, content: toJson(lyrics), source: meta.source, created_at: Math.floor(Date.now() / 1000) };
      await db.put("lyrics", row);
      set({ library: [lyricsFromRow(row), ...get().library.filter((l) => l.id !== id)] });
    }),
    deleteLyrics: (id) => guard(async () => {
      await db.remove("lyrics", id);
      set({ library: get().library.filter((l) => l.id !== id) });
    }),
    clearCache: () => guard(async () => {
      for (const l of get().library.filter((l) => l.source !== "import")) await get().deleteLyrics(l.id);
    }),

    reset: () => guard(async () => {
      get().set({ ...DEFAULT_SETTINGS, onboarded: true, lang: get().settings.lang, look: { ...DEFAULT_LOOK, typography: TYPOGRAPHY, animation: ANIMATION, glow: GLOW } });
    }),

    async backup() {
      const data: Row = { app: "LumiVerse", version: 1 };
      for (const t of TABLES) data[t] = (await db.list(t)).filter((r) => r.key !== "bridgeToken");
      return JSON.stringify(data, null, 2);
    },
    restore: (json) => guard(async () => {
      const data = JSON.parse(json);
      if (data?.app !== "LumiVerse" || !TABLES.every((t) => Array.isArray(data[t]))) throw new Error("invalid backup");
      clearTimeout(saveTimer);
      for (const t of TABLES) {
        if (t !== "settings") await db.remove(t, null);
        for (const row of data[t]) if (row.key !== "bridgeToken") await db.put(t, row);
      }
      await get().load();
    }),
  };
});

export function savedFor(library: SavedLyrics[], track: { title: string; artist: string }): Lyrics | null {
  const row = library.find((l) => l.id === trackKey(track));
  if (!row) return null;
  try { return parseJson(row.content); } catch { return null; }
}
