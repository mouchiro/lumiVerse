import { Pause, Play } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { sample } from "../../core/sample";
import { lyricTime } from "../../core/sync";
import type { Look, Lyrics } from "../../core/types";
import { useT } from "../../i18n";
import { clock, overlayMessage, timedLyrics, totalOffset } from "../../state/controller";
import { useStore } from "../../state/store";
import { LyricCanvas } from "./LyricCanvas";

export function Preview({ look, live = false, lyrics: custom, onTime }: { look?: Look; live?: boolean; lyrics?: Lyrics; onTime?(t: number): void }) {
  const t = useT();
  const settings = useStore((s) => s.settings);
  const [source, setSource] = useState<"sample" | "live">(live ? "live" : "sample");
  const [playing, setPlaying] = useState(true);
  const demo = useMemo(() => sample("medium", true), []);
  const lyrics = custom ?? demo;
  const duration = custom ? (custom.lines[custom.lines.length - 1]?.end ?? 0) + 1 : demo.duration;
  const timeline = useRef({ at: 0, last: performance.now() });
  const scrub = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let raf = 0;
    const step = (now: number) => {
      const tl = timeline.current;
      if (playing) tl.at = (tl.at + (now - tl.last) / 1000) % Math.max(1, duration);
      tl.last = now;
      if (scrub.current && playing) scrub.current.value = String(tl.at);
      onTime?.(tl.at);
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [playing, duration, onTime]);

  const scene = () => {
    const s = useStore.getState();
    const shown = look ?? s.settings.look;
    const solid = { ...shown, backgroundOpacity: Math.max(shown.backgroundOpacity, 1) };
    if (source === "live" && !custom) {
      const message = overlayMessage(s.lyricsStatus, !!s.playback);
      const offset = totalOffset(s);
      const shownLyrics = timedLyrics(s.lyrics, s.settings.guessWords);
      return { look: solid, lyrics: shownLyrics, time: s.lyrics ? lyricTime(s.lyrics, clock.position(), offset) : 0, message: message ?? undefined };
    }
    return { look: solid, lyrics, time: lyricTime(lyrics, timeline.current.at) };
  };

  const sim = source === "sample" || !!custom;
  return (
    <div className="space-y-2">
      <div className="mx-auto overflow-hidden rounded-xl border border-line bg-black" style={{ aspectRatio: 16 / 9, maxHeight: "46vh", maxWidth: "calc(46vh * 16 / 9)" }}>
        <LyricCanvas scene={scene} gpu={settings.performance.gpu} fps={settings.performance.fps} quality={settings.performance.quality} transition={settings.switching.transition} />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {sim && (
          <>
            <button className="btn-icon" aria-label={t(playing ? "act.pause" : "act.play")} onClick={() => setPlaying(!playing)}>{playing ? <Pause size={16} /> : <Play size={16} />}</button>
            <input ref={scrub} type="range" className="min-w-32 flex-1" aria-label={t("preview.position")} min={0} max={duration} step={0.05} defaultValue={0} onChange={(e) => (timeline.current.at = Number(e.target.value))} />
          </>
        )}
        {!custom && (
          <select className="input" aria-label={t("preview.sample")} value={source} onChange={(e) => setSource(e.target.value as "sample" | "live")}>
            <option value="sample">{t("preview.sample")}</option>
            <option value="live">{t("preview.live")}</option>
          </select>
        )}
      </div>
    </div>
  );
}
