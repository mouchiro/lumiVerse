import { autoPalette, dominantColors, type ColorMode } from "../core/color";
import { lrclib, searchAll, trackKey, betterLyrics, hasWordTiming } from "../core/providers";
import { lineIndexAt, lyricTime, PlaybackClock } from "../core/sync";
import type { Look, Lyrics, Playback } from "../core/types";
import { broadcast, call, native, on, type Display } from "../platform";
import { t } from "../i18n";
import { lookFor, nextStyle } from "./looks";
import { startUpdates } from "./update";
import { startLights } from "./lights";
import { DEFAULT_PROFILE, savedFor, useStore, type Action, type State } from "./store";

export const clock = new PlaybackClock();
const providers = [lrclib(), betterLyrics()];
const isOnline = (source?: string) => providers.some((p) => p.id === source);
/** Songs already re-searched for word timing since the app started. */
const upgradeTried = new Set<string>();
const retried = new Set<string>();
const get = () => useStore.getState();

export interface OverlayState {
  playback: Playback | null;
  lyrics: Lyrics | null;
  offset: number;
  looks: Record<string, Look>;
  message: string | null;
  hideWhenIdle: boolean;
  editing: boolean;
  performance: State["settings"]["performance"];
  transition: "fade" | "zoom" | "slide";
  lang: "en" | "fr";
}

let search: AbortController | null = null;

export function songOffset(s: State = get()) {
  return s.playback ? (s.settings.offsets[trackKey(s.playback.track)] ?? 0) : 0;
}
export const totalOffset = (s: State = get()) => songOffset(s) + s.settings.globalOffset;

export function setSongOffset(value: number) {
  const { playback, settings, set } = get();
  if (playback) set({ offsets: { ...settings.offsets, [trackKey(playback.track)]: Math.round(value * 100) / 100 } });
}

/** The user clicked a line at the moment it is sung. */
export function alignLine(start: number) {
  const { lyrics, settings } = get();
  if (lyrics) setSongOffset(clock.position() - lyrics.offset - settings.globalOffset - start);
}

let timedCache: [Lyrics, Lyrics] | null = null;
/** Without exact word times, a whole line can be shown at once instead of guessing. */
export function timedLyrics(lyrics: Lyrics | null, estimate: boolean): Lyrics | null {
  if (!lyrics || estimate) return lyrics;
  if (timedCache?.[0] !== lyrics)
    timedCache = [lyrics, { ...lyrics, lines: lyrics.lines.map((l) => (l.exactWords ? l : { ...l, words: l.words.map((w) => ({ ...w, start: l.start, end: l.start + 0.25 })) })) }];
  return timedCache[1];
}

export async function resolveLyrics(force = false) {
  const { playback, library, settings, saveLyrics } = get();
  search?.abort();
  if (!playback) return useStore.setState({ lyrics: null, lyricsStatus: "idle" });
  const track = playback.track;
  const saved = savedFor(library, track);
  const source = library.find((l) => l.id === trackKey(track))?.source;
  if (saved && !(force && isOnline(source))) {
    useStore.setState({ lyrics: saved, lyricsStatus: "found", lyricsSource: source });
    // Lyrics cached with line timing only are searched once more for word timing.
    if (settings.onlineLyrics && isOnline(source) && !hasWordTiming(saved) && !upgradeTried.has(trackKey(track))) upgrade(track);
    return;
  }
  if (!settings.onlineLyrics) return useStore.setState({ lyrics: null, lyricsStatus: "missing" });
  useStore.setState({ lyrics: null, lyricsStatus: "loading" });
  const request = (search = new AbortController());
  const timeout = setTimeout(() => request.abort("timeout"), 12000);
  try {
    const found = await searchAll(providers, track, request.signal);
    if (search !== request) return;
    if (!found) return useStore.setState({ lyricsStatus: "missing" });
    useStore.setState({ lyrics: found.lyrics, lyricsStatus: "found", lyricsSource: found.source });
    await saveLyrics(found.lyrics, { title: track.title, artist: track.artist, duration: track.duration, format: "json", source: found.source });
  } catch (e) {
    if (search !== request) return;
    console.warn("lyrics search failed", e);
    useStore.setState({ lyricsStatus: "missing" });
    // A provider that failed once often answers a little later.
    const key = trackKey(track);
    if (!retried.has(key)) {
      retried.add(key);
      setTimeout(() => search === request && void resolveLyrics(), 15000);
    }
  } finally {
    clearTimeout(timeout);
  }
}

async function upgrade(track: Playback["track"]) {
  upgradeTried.add(trackKey(track));
  const request = (search = new AbortController());
  const timeout = setTimeout(() => request.abort("timeout"), 12000);
  try {
    const found = await searchAll(providers, track, request.signal);
    if (search !== request || !found || !hasWordTiming(found.lyrics)) return;
    useStore.setState({ lyrics: found.lyrics, lyricsSource: found.source });
    await get().saveLyrics(found.lyrics, { title: track.title, artist: track.artist, duration: track.duration, format: "json", source: found.source });
  } catch (e) {
    console.warn("word timing search failed", e);
  } finally {
    clearTimeout(timeout);
  }
}

export function imageColors(src: string): Promise<string[]> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      const c = document.createElement("canvas");
      c.width = c.height = 64;
      const ctx = c.getContext("2d")!;
      ctx.drawImage(img, 0, 0, 64, 64);
      resolve(dominantColors(ctx.getImageData(0, 0, 64, 64).data));
    };
    img.onerror = () => reject(new Error("image unavailable"));
    img.src = src;
  });
}

export async function applyColorMode(mode: ColorMode) {
  const { settings, playback, set } = get();
  set({ colorMode: mode });
  if (mode === "manual") return;
  let colors: string[];
  if (mode === "random") {
    const { hsl } = await import("../core/color");
    const h = Math.random() * 360;
    colors = [hsl(h, 0.85, 0.6), hsl(h + 60 + Math.random() * 180, 0.7, 0.6)];
  } else if (mode === "wallpaper") {
    const url = await call<string>("wallpaper");
    if (!url) throw new Error(t("error.wallpaper"));
    colors = await imageColors(url);
  } else {
    if (!playback?.track.artwork) return;
    colors = await imageColors(playback.track.artwork);
  }
  const palette = autoPalette(mode, colors, { ...settings.look.palette, id: "auto", name: "Auto", builtin: true });
  get().setLook({ palette });
}

export function cycleStyle(step: number) {
  const { settings, favorites } = get();
  get().setLook({ styleId: nextStyle(settings.look.styleId, step, favorites, { mode: "sequential", favoritesOnly: false }) });
}

/** Opaque color on the whole screen, behind every other window. */
export function hideWallpaper() {
  const { settings, set, setLook } = get();
  // The halo already fills the screen.
  if (!settings.look.halo) setLook({ backdrop: settings.look.backdrop ?? settings.look.palette.background });
  set({ overlay: { ...settings.overlay, visible: true, fullscreen: true, desktop: true, alwaysOnTop: false, clickThrough: true, hideWhenIdle: false } });
}

export function runAction(action: Action) {
  const { settings, set, setGlow, go } = get();
  const overlay = settings.overlay;
  if (action === "toggle_lyrics") set({ overlay: { ...overlay, visible: !overlay.visible } });
  if (action === "next_style") cycleStyle(1);
  if (action === "previous_style") cycleStyle(-1);
  if (action === "lyrics_earlier") setSongOffset(songOffset() - 0.2);
  if (action === "lyrics_later") setSongOffset(songOffset() + 0.2);
  if (action === "toggle_glow") setGlow({ enabled: !settings.look.glow.enabled });
  if (action === "open_settings") { go("settings"); showSelf(); }
  if (action === "toggle_fullscreen") set({ overlay: { ...overlay, fullscreen: !overlay.fullscreen } });
  if (action === "hide_window") set({ overlay: { ...overlay, visible: false, fullscreen: false } });
}

async function showSelf() {
  if (!native) return;
  const { getCurrentWindow } = await import("@tauri-apps/api/window");
  await getCurrentWindow().show();
  await getCurrentWindow().setFocus();
}

export function targetDisplays(s: State): Display[] {
  const { displayMode, singleDisplay } = s.settings;
  if (displayMode === "all") return s.monitors;
  if (displayMode === "custom") return s.monitors.filter((m) => (s.profiles[m.id] ?? DEFAULT_PROFILE).enabled);
  const one = s.monitors.find((m) => m.id === singleDisplay) ?? s.monitors.find((m) => m.primary) ?? s.monitors[0];
  return one ? [one] : [];
}

export function overlayMessage(status: State["lyricsStatus"], hasPlayback: boolean): string | null {
  if (!hasPlayback) return t("status.noPlayer");
  if (status === "loading") return t("status.loading");
  if (status === "missing") return t("status.missing");
  return null;
}

export function overlayState(s: State = get()): OverlayState {
  const { settings } = s;
  return {
    playback: s.playback,
    lyrics: timedLyrics(s.lyrics, settings.guessWords),
    offset: totalOffset(s),
    looks: Object.fromEntries(s.monitors.map((m) => [m.id, lookFor(settings.look, settings.displayMode === "single" ? undefined : s.profiles[m.id], s.palettes)])),
    message: overlayMessage(s.lyricsStatus, !!s.playback),
    hideWhenIdle: settings.overlay.hideWhenIdle,
    editing: !settings.overlay.clickThrough,
    performance: settings.performance,
    transition: settings.switching.transition,
    lang: settings.lang,
  };
}

let lastSync = "";

async function syncWindows(s: State) {
  const o = s.settings.overlay;
  const overlays = o.visible
    ? targetDisplays(s).map((m) => {
        const b = o.fullscreen ? { x: 0, y: 0, width: 1, height: 1 } : (s.profiles[m.id] ?? DEFAULT_PROFILE).bounds;
        return { displayId: m.id, ...b, clickThrough: o.clickThrough, alwaysOnTop: o.alwaysOnTop, desktop: o.desktop };
      })
    : [];
  const key = JSON.stringify([overlays, s.monitors]);
  if (key === lastSync) return;
  lastSync = key;
  try {
    await call("overlay_sync", { overlays });
    await broadcast("overlay-state", overlayState(get()));
  } catch (e) { s.fail(e); }
}

async function syncShortcuts(shortcuts: State["settings"]["shortcuts"]) {
  if (!native) return;
  const { register, unregisterAll } = await import("@tauri-apps/plugin-global-shortcut");
  await unregisterAll();
  for (const [action, s] of Object.entries(shortcuts)) {
    // Bare keys would be stolen from every other program, so they stay in-window.
    if (!s.enabled || !s.keys.includes("+")) continue;
    try {
      await register(s.keys, (e) => { if (e.state === "Pressed") runAction(action as Action); });
    } catch (e) {
      get().fail(`${t("error.shortcut")} ${s.keys}: ${e}`);
    }
  }
}

function onTrack(playback: Playback) {
  const s = get();
  const key = trackKey(playback.track);
  const preset = s.settings.autoLoadPresets ? s.settings.songPresets[key] : undefined;
  if (preset) s.applyPreset(preset);
  else {
    const sw = s.settings.switching;
    if (sw.mode !== "off" && sw.every === "song" && s.settings.recent.length)
      s.setLook({ styleId: nextStyle(s.settings.look.styleId, 1, s.favorites, sw) });
  }
  const entry = { title: playback.track.title, artist: playback.track.artist };
  s.set({ recent: [entry, ...s.settings.recent.filter((r) => trackKey(r) !== key)].slice(0, 8) });
}

let trackId = "";
let artSeen: string | null = null;

export function receivePlayback(playback: Playback | null) {
  clock.update(playback);
  useStore.setState({ playback });
  const id = playback ? trackKey(playback.track) : "";
  if (id !== trackId) {
    trackId = id;
    if (playback) onTrack(playback);
    resolveLyrics();
  }
  const art = playback?.track.artwork ?? null;
  if (art !== artSeen) {
    artSeen = art;
    const mode = get().settings.colorMode;
    if (art && ["artwork", "dominant", "complementary"].includes(mode)) applyColorMode(mode).catch(console.warn);
  }
  broadcast("overlay-state", overlayState());
}

export function configureSources() {
  const { preferredSource, disabledSources } = get().settings;
  return call("media_configure", { preferred: preferredSource, disabled: disabledSources });
}

export async function startController() {
  await get().load();
  if (!get().settings.restoreSession && get().settings.overlay.visible)
    get().set({ overlay: { ...get().settings.overlay, visible: false, fullscreen: false } });

  useStore.subscribe((s, prev) => {
    if (s.settings !== prev.settings) {
      if (s.settings.closeToTray !== prev.settings.closeToTray) call("set_close_to_tray", { enabled: s.settings.closeToTray });
      if (s.settings.shortcuts !== prev.settings.shortcuts) syncShortcuts(s.settings.shortcuts).catch(s.fail);
      if (s.settings.preferredSource !== prev.settings.preferredSource || s.settings.disabledSources !== prev.settings.disabledSources) configureSources();
      if (s.settings.onlineLyrics && !prev.settings.onlineLyrics && !s.lyrics) resolveLyrics();
    }
    if (s.settings !== prev.settings || s.profiles !== prev.profiles || s.monitors !== prev.monitors) syncWindows(s);
    if (s.settings !== prev.settings || s.lyrics !== prev.lyrics || s.lyricsStatus !== prev.lyricsStatus || s.profiles !== prev.profiles || s.palettes !== prev.palettes)
      broadcast("overlay-state", overlayState(s));
  });

  await startLights();
  await on<Playback | null>("playback", receivePlayback);
  await on<Display[]>("displays", (monitors) => useStore.setState({ monitors }));
  await on<null>("overlay-ready", () => broadcast("overlay-state", overlayState()));
  await on<{ displayId: string; x: number; y: number; width: number; height: number }>("overlay-bounds", (b) => {
    const m = get().monitors.find((x) => x.id === b.displayId);
    if (!m || get().settings.overlay.fullscreen) return;
    get().saveProfile(b.displayId, { bounds: { x: (b.x - m.x) / m.width, y: (b.y - m.y) / m.height, width: b.width / m.width, height: b.height / m.height } });
  });
  await on<Action>("overlay-action", runAction);
  await on<string>("tray", (id) => {
    if (id === "toggle") runAction("toggle_lyrics");
    if (id === "unlock") get().set({ overlay: { ...get().settings.overlay, clickThrough: !get().settings.overlay.clickThrough } });
  });

  const s = get().settings;
  await call("set_close_to_tray", { enabled: s.closeToTray });
  void startUpdates().catch(get().fail);
  await configureSources();
  await syncShortcuts(s.shortcuts).catch(get().fail);
  await syncWindows(get());
  const current = await call<Playback | null>("playback_current");
  if (current) receivePlayback(current);

  // Style switching by line count follows the song, not a timer.
  let lastStep = -1;
  setInterval(() => {
    const { lyrics, settings, playback, favorites, setLook } = get();
    const sw = settings.switching;
    if (!lyrics || !playback || sw.mode === "off" || sw.every !== "lines") return;
    const step = Math.floor((lineIndexAt(lyrics.lines, lyricTime(lyrics, clock.position())) + 1) / Math.max(1, sw.lines));
    if (lastStep >= 0 && step !== lastStep) setLook({ styleId: nextStyle(settings.look.styleId, 1, favorites, sw) });
    lastStep = step;
  }, 500);
}
