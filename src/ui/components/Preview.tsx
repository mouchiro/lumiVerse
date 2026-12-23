import { Pause, Play } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { trackKey } from "../../core/providers";
import { sample, type SampleLength } from "../../core/sample";
import { lyricTime } from "../../core/sync";
import type { Look, Lyrics } from "../../core/types";
import { useT } from "../../i18n";
import { clock, overlayMessage } from "../../state/controller";
import { useStore } from "../../state/store";
import { LyricCanvas } from "./LyricCanvas";

const RATIOS = { "16:9": 16 / 9, "16:10": 16 / 10, "21:9": 21 / 9, "4:3": 4 / 3, "9:16": 9 / 16 };

export function Preview({ look, live = false, lyrics: custom, onTime }: { look?: Look; live?: boolean; lyrics?: Lyrics; onTime?(t: number): void }) {
  const t = useT();
  const settings = useStore((s) => s.settings);
  const [source, setSource] = useState<"sample" | "live">(live ? "live" : "sample");
  const [length, setLength] = useState<SampleLength>("medium");
  const [words, setWords] = useState(true);
  const [ratio, setRatio] = useState<keyof typeof RATIOS>("16:9");
  const [playing, setPlaying] = useState(true);
  const demo = useMemo(() => sample(length, words), [length, words]);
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
      const offset = s.playback ? (s.settings.offsets[trackKey(s.playback.track)] ?? 0) : 0;
      return { look: solid, lyrics: s.lyrics, time: s.lyrics ? lyricTime(s.lyrics, clock.position(), offset) : 0, message: message ?? undefined };
    }
    return { look: solid, lyrics, time: lyricTime(lyrics, timeline.current.at) };
  };

  const sim = source === "sample" || !!custom;
  return (
    <div className="space-y-2">
      <div className="mx-auto overflow-hidden rounded-xl border border-line bg-black" style={{ aspectRatio: RATIOS[ratio], maxHeight: "46vh", maxWidth: `calc(46vh * ${RATIOS[ratio]})` }}>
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
        {!custom && source === "sample" && (
          <>
            <select className="input" aria-label={t("preview.medium")} value={length} onChange={(e) => setLength(e.target.value as SampleLength)}>
              <option value="short">{t("preview.short")}</option><option value="medium">{t("preview.medium")}</option><option value="long">{t("preview.long")}</option>
            </select>
            <select className="input" aria-label={t("preview.words")} value={words ? "w" : "l"} onChange={(e) => setWords(e.target.value === "w")}>
              <option value="w">{t("preview.words")}</option><option value="l">{t("preview.lines")}</option>
            </select>
          </>
        )}
        <select className="input" aria-label={t("preview.ratio")} value={ratio} onChange={(e) => setRatio(e.target.value as keyof typeof RATIOS)}>
          {Object.keys(RATIOS).map((r) => <option key={r}>{r}</option>)}
        </select>
      </div>
    </div>
  );
}
