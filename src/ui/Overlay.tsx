import { getCurrentWindow } from "@tauri-apps/api/window";
import { useEffect, useRef, useState } from "react";
import { DEFAULT_LOOK } from "../core/defaults";
import { lyricTime, PlaybackClock } from "../core/sync";
import type { Playback } from "../core/types";
import { fr, en } from "../i18n";
import { broadcast, native, on } from "../platform";
import type { OverlayState } from "../state/controller";
import { LyricCanvas } from "./components/LyricCanvas";
import { loadFonts } from "./fonts";

export function Overlay({ displayId }: { displayId: string }) {
  const [state, setState] = useState<OverlayState | null>(null);
  const latest = useRef<OverlayState | null>(null);
  const clock = useRef(new PlaybackClock());

  useEffect(() => {
    document.documentElement.classList.add("overlay");
    loadFonts().catch(console.warn);
    const apply = (s: OverlayState) => {
      latest.current = s;
      clock.current.update(s.playback);
      setState(s);
      loadFonts().catch(console.warn);
    };
    const offs = [
      on<OverlayState>("overlay-state", apply),
      // Playback arrives straight from the backend, without a round trip through the main window.
      on<Playback | null>("playback", (p) => {
        clock.current.update(p);
        if (latest.current) apply({ ...latest.current, playback: p });
      }),
    ];
    offs[0].then(() => broadcast("overlay-ready", null));

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") broadcast("overlay-action", "hide_window");
      if (e.key === "F11") { e.preventDefault(); broadcast("overlay-action", "toggle_fullscreen"); }
    };
    addEventListener("keydown", onKey);

    let timer: ReturnType<typeof setTimeout>;
    const report = () => {
      clearTimeout(timer);
      timer = setTimeout(async () => {
        if (!latest.current?.editing) return;
        const w = getCurrentWindow();
        const [p, s] = await Promise.all([w.outerPosition(), w.outerSize()]);
        broadcast("overlay-bounds", { displayId, x: p.x, y: p.y, width: s.width, height: s.height });
      }, 400);
    };
    const windowOffs = native ? [getCurrentWindow().onMoved(report), getCurrentWindow().onResized(report)] : [];

    return () => {
      removeEventListener("keydown", onKey);
      [...offs, ...windowOffs].forEach((p) => p.then((off) => off()));
    };
  }, [displayId]);

  if (!state) return null;
  const hidden = state.hideWhenIdle && !state.playback?.playing && !state.editing;
  const p = state.performance;
  const look = state.looks[displayId] ?? DEFAULT_LOOK;
  const scene = () => {
    const s = latest.current!;
    const base = s.looks[displayId] ?? DEFAULT_LOOK;
    return {
      look: p.energySaver ? { ...base, animation: { ...base.animation, particles: false } } : base,
      lyrics: s.lyrics,
      time: s.lyrics ? lyricTime(s.lyrics, clock.current.position(), s.offset) : 0,
      message: s.editing || s.playback ? (s.message ?? undefined) : undefined,
    };
  };
  const dict = state.lang === "fr" ? fr : en;
  return (
    <div className="fixed inset-0">
      {!hidden && (
        <LyricCanvas scene={scene} gpu={p.gpu} fps={p.energySaver ? 30 : p.fps} quality={p.energySaver ? Math.min(0.7, p.quality) : p.quality} transition={state.transition} />
      )}
      {state.editing && (
        <>
          <div data-tauri-drag-region className="absolute inset-0 cursor-move border-2 border-dashed" style={{ borderColor: look.palette.highlight }} />
          <span className="pointer-events-none absolute top-2 left-2 rounded bg-black/70 px-2 py-1 text-xs text-white">{dict["window.drag"]}</span>
          <div className="absolute right-0 bottom-0 size-5 cursor-nwse-resize bg-white/70" onMouseDown={() => getCurrentWindow().startResizeDragging("SouthEast")} />
        </>
      )}
    </div>
  );
}
