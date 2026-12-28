import { Minus, Music2, Pause, Play, Plus, RefreshCw, Repeat, Repeat1, Shuffle, SkipBack, SkipForward } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { formatClock } from "../../core/parsers";
import { trackKey } from "../../core/providers";
import { lineIndexAt, lyricTime } from "../../core/sync";
import type { Line } from "../../core/types";
import { STYLES } from "../../engine/styles";
import { useT } from "../../i18n";
import { call } from "../../platform";
import { alignLine, clock, resolveLyrics, setSongOffset, songOffset, timedLyrics, totalOffset } from "../../state/controller";
import { useStore } from "../../state/store";
import { Empty, Select } from "../components/controls";
import { Grain } from "../components/Grain";
import { OverlayButton } from "../components/OverlayButton";

const send = (action: string, value = 0) => call("media_command", { action, value }).catch(useStore.getState().fail);

function Seek() {
  const t = useT();
  const duration = useStore((s) => s.playback?.track.duration ?? 0);
  const enabled = useStore((s) => !!s.playback?.controls?.seek);
  const input = useRef<HTMLInputElement>(null);
  const label = useRef<HTMLSpanElement>(null);
  const dragging = useRef(false);
  useEffect(() => {
    const id = setInterval(() => {
      if (dragging.current) return;
      const p = clock.position();
      if (input.current) input.current.value = String(p);
      if (label.current) label.current.textContent = formatClock(p).slice(0, 5);
    }, 200);
    return () => clearInterval(id);
  }, []);
  const commit = () => {
    if (!dragging.current) return;
    dragging.current = false;
    send("seek", Number(input.current!.value));
  };
  return (
    <div>
      <input ref={input} type="range" className="w-full" aria-label={t("player.seek")} min={0} max={duration || 1} step={0.1} defaultValue={0} disabled={!enabled || !duration}
        onChange={(e) => { dragging.current = true; if (label.current) label.current.textContent = formatClock(Number(e.target.value)).slice(0, 5); }}
        onPointerUp={commit} onKeyUp={commit} onBlur={commit} />
      <div className="flex justify-between text-xs tabular-nums text-muted"><span ref={label}>00:00</span><span>{formatClock(duration).slice(0, 5)}</span></div>
    </div>
  );
}

function Transport() {
  const t = useT();
  const playback = useStore((s) => s.playback);
  const c = playback?.controls;
  const repeat = playback?.repeat ?? 0;
  const button = "grid size-11 place-items-center rounded-xl hover:bg-raised disabled:opacity-30 disabled:hover:bg-transparent";
  return (
    <div className="flex items-center justify-center gap-2">
      <button className={`${button} ${playback?.shuffle ? "text-accent" : ""}`} aria-label={t("player.shuffle")} title={t("player.shuffle")} aria-pressed={!!playback?.shuffle}
        disabled={!c?.shuffle} onClick={() => send("shuffle", playback?.shuffle ? 0 : 1)}><Shuffle size={19} /></button>
      <button className={button} aria-label={t("player.previous")} title={t("player.previous")} disabled={!c?.previous} onClick={() => send("previous")}><SkipBack size={24} fill="currentColor" /></button>
      <button className="grid size-14 place-items-center rounded-2xl bg-accent text-bg disabled:opacity-30" aria-label={t("player.toggle")} title={t("player.toggle")} disabled={!c?.toggle} onClick={() => send("toggle")}>
        {playback?.playing ? <Pause size={24} fill="currentColor" /> : <Play size={24} fill="currentColor" />}
      </button>
      <button className={button} aria-label={t("player.next")} title={t("player.next")} disabled={!c?.next} onClick={() => send("next")}><SkipForward size={24} fill="currentColor" /></button>
      <button className={`${button} ${repeat ? "text-accent" : ""}`} aria-label={t("player.repeat")} title={t("player.repeat")} aria-pressed={repeat > 0}
        disabled={!c?.repeat} onClick={() => send("repeat", (repeat + 1) % 3)}>{repeat === 1 ? <Repeat1 size={19} /> : <Repeat size={19} />}</button>
    </div>
  );
}

/** Large scrolling lyrics where the sung line fills letter by letter. */
function Lyrics({ align, view }: { align: boolean; view: "wordly" | "liner" }) {
  const lyrics = useStore((s) => s.lyrics);
  const estimate = useStore((s) => s.settings.guessWords);
  const canSeek = useStore((s) => !!s.playback?.controls?.seek);
  const [index, setIndex] = useState(-1);
  const box = useRef<HTMLDivElement>(null);
  const shown = timedLyrics(lyrics, estimate);

  useEffect(() => {
    if (!shown) return;
    let raf = 0;
    const frame = () => {
      raf = requestAnimationFrame(frame);
      // A tenth of a second early, so the letter is lit when it is heard.
      const time = lyricTime(shown, clock.position(), totalOffset()) + 0.1;
      const i = lineIndexAt(shown.lines, time);
      setIndex(i);
      const line: Line | undefined = shown.lines[i];
      const words = box.current?.querySelectorAll<HTMLElement>("[data-word]");
      words?.forEach((el, w) => {
        const word = line?.words[w];
        if (!word) return;
        const whole = !line!.exactWords && !estimate;
        const done = whole ? 1 : (time - word.start) / Math.max(0.05, word.end - word.start);
        if (view === "wordly") {
          el.style.opacity = done > 0 ? "1" : "0.25";
          el.style.color = !whole && done > 0 && done < 1 ? "var(--accent)" : "";
          return;
        }
        // The word rises a little once it has been sung.
        el.style.transform = done > 0 ? "translateY(-0.06em)" : "";
        const letters = el.children;
        for (let k = 0; k < letters.length; k++) (letters[k] as HTMLElement).style.opacity = done * letters.length > k ? "1" : "0.35";
      });
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [shown, estimate, view]);

  useEffect(() => {
    const list = box.current;
    const el = list?.querySelector<HTMLElement>(`[data-line="${Math.max(0, index)}"]`);
    if (!list || !el) return;
    const smooth = !matchMedia("(prefers-reduced-motion: reduce)").matches;
    list.scrollTo({ top: el.offsetTop - list.clientHeight * 0.35, behavior: smooth ? "smooth" : "auto" });
  }, [index, shown]);

  if (!shown) return null;
  const click = (start: number) => {
    if (align) alignLine(start);
    else if (canSeek) send("seek", Math.max(0, start + shown.offset + totalOffset()));
  };
  return (
    <div ref={box} className="relative h-full overflow-y-auto pr-2">
      <div className="h-[18vh]" />
      {shown.lines.map((l, i) => {
        const distance = Math.abs(i - Math.max(0, index));
        const liner = view === "liner";
        return (
          <button key={i} data-line={i} onClick={() => click(l.start)} aria-current={i === index ? "true" : undefined}
            style={liner && i !== index ? { opacity: Math.max(0.12, 0.42 - distance * 0.07), filter: `blur(${Math.min(3, (distance - 1) * 0.8)}px)` } : undefined}
            className={`display block w-full rounded-xl px-3 py-3 leading-snug hover:bg-white/5 ${liner ? "text-left text-3xl xl:text-4xl" : "text-center text-2xl xl:text-3xl"} ${!liner && i !== index ? "opacity-25" : ""}`}>
            {i === index
              ? l.words.map((w, k) => (
                <span key={k}><span data-word className="inline-block">{liner ? Array.from(w.text).map((ch, n) => <span key={n}>{ch}</span>) : w.text}</span>{" "}</span>
              ))
              : l.text}
          </button>
        );
      })}
      <div className="h-[40vh]" />
    </div>
  );
}

function Start() {
  const t = useT();
  const go = useStore((s) => s.go);
  return (
    <div className="grid h-full place-items-center">
      <div className="max-w-md">
        <h1 className="display text-3xl">{t("start.title")}</h1>
        <ol className="mt-5 space-y-4">
          {([1, 2, 3] as const).map((n) => (
            <li key={n} className="flex gap-3">
              <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-raised text-sm font-semibold text-accent">{n}</span>
              <span className="pt-0.5">{t(`start.${n}`)}</span>
            </li>
          ))}
        </ol>
        <div className="mt-6 flex flex-wrap gap-2">
          <button className="btn" onClick={() => go("look")}>{t("start.look")}</button>
          <button className="btn" onClick={() => go("settings")}>{t("start.help")}</button>
        </div>
      </div>
    </div>
  );
}

export function Player() {
  const t = useT();
  const { playback, lyrics, lyricsStatus, lyricsSource, settings, presets, set, setLook, go } = useStore();
  const [align, setAlign] = useState(false);
  const key = playback ? trackKey(playback.track) : "";
  const art = playback?.track.artwork;
  const offset = settings.offsets[key] ?? 0;
  const c = playback?.controls;
  const limited = c && !(c.toggle && c.next && c.previous && c.seek && c.shuffle && c.repeat);
  return (
    <div className="relative h-full overflow-hidden">
      {art && <img src={art} alt="" aria-hidden className="absolute inset-0 size-full scale-125 object-cover opacity-25 blur-3xl" />}
      <div className="relative grid h-full grid-cols-[minmax(15rem,21rem)_1fr] gap-6 p-6">
        <div className="min-h-0 space-y-4 overflow-y-auto">
          <div className="relative grid aspect-square w-full place-items-center overflow-hidden rounded-2xl bg-card text-muted">
            {art ? <img src={art} alt="" className="size-full object-cover" /> : <Music2 size={56} />}
            <Grain />
          </div>
          <div>
            <p className="display truncate text-2xl">{playback?.track.title ?? t("home.nothing")}</p>
            {playback && <p className="truncate text-sm text-muted">{playback.track.artist}  |  {playback.sourceName}</p>}
          </div>
          <Seek />
          <Transport />
          {limited && <p className="text-xs text-muted">{t("player.noControl")}</p>}
          <div className="flex justify-center"><OverlayButton /></div>
          <details className="text-sm">
            <summary className="cursor-pointer text-muted">{t("player.options")}</summary>
            <Select label={t("displays.style")} value={settings.look.styleId} options={STYLES.map((s) => [s.id, s.name])} onChange={(styleId) => setLook({ styleId })} />
            {playback && (
              <Select label={t("now.preset")} value={settings.songPresets[key] ?? ""} options={[["", t("now.none")], ...presets.map((p) => [p.id, p.name] as [string, string])]}
                onChange={(id) => {
                  const songPresets = { ...settings.songPresets };
                  if (id) songPresets[key] = id; else delete songPresets[key];
                  set({ songPresets });
                  if (id) useStore.getState().applyPreset(id);
                }} />
            )}
          </details>
        </div>
        <section className="flex min-h-0 flex-col" aria-label={t("player.lyrics")}>
          <div className="flex flex-wrap items-center justify-end gap-2">
            <div className="mr-auto flex gap-1 rounded-xl bg-raised p-1" role="group" aria-label={t("player.view")}>
              {([["wordly", "Wordly"], ["liner", "Liner Wordly"]] as const).map(([id, label]) => (
                <button key={id} aria-pressed={settings.playerView === id} onClick={() => set({ playerView: id })}
                  className={`rounded-lg px-3 py-1 text-sm ${settings.playerView === id ? "bg-accent text-bg" : "text-muted hover:text-fg"}`}>{label}</button>
              ))}
            </div>
            {playback && (
              <>
                <div className="flex items-center rounded-xl bg-raised">
                  <button className="btn-icon" aria-label={t("player.earlier")} title={t("player.earlier")} onClick={() => setSongOffset(songOffset() - 0.1)}><Minus size={15} /></button>
                  <button className="w-16 text-sm tabular-nums" title={t("sync.reset")} aria-label={`${t("sync.reset")} ${offset}`} onClick={() => setSongOffset(0)}>{offset.toFixed(1)} s</button>
                  <button className="btn-icon" aria-label={t("player.later")} title={t("player.later")} onClick={() => setSongOffset(songOffset() + 0.1)}><Plus size={15} /></button>
                </div>
                <button className={align ? "btn-primary" : "btn"} aria-pressed={align} disabled={!lyrics} onClick={() => setAlign(!align)}>{t("player.align")}</button>
                <button className="btn" onClick={() => resolveLyrics(true)}><RefreshCw size={14} /> {t("act.search")}</button>
                <button className="btn" onClick={() => go(lyrics ? `import:${key}` : "import")}>{t("now.edit")}</button>
              </>
            )}
          </div>
          {align && <p className="mt-2 text-right text-sm text-accent">{t("player.alignHint")}</p>}
          <div className="min-h-0 flex-1">
            {lyrics
              ? <Lyrics key={settings.playerView} align={align} view={settings.playerView} />
              : !playback ? <Start />
              : <div className="grid h-full place-items-center"><Empty>{t(lyricsStatus === "loading" ? "status.loading" : lyricsStatus === "offline" ? "status.offline" : "status.missing")}</Empty></div>}
          </div>
          {lyrics && <p className="pt-2 text-right text-xs text-muted">{t(lyrics.lines.every((l) => l.exactWords) ? "now.exact" : lyrics.lines.some((l) => l.exactWords) ? "now.partial" : settings.guessWords ? "now.estimated" : "now.lineOnly")}. {t("now.source")}: {lyricsSource}</p>}
        </section>
      </div>
    </div>
  );
}
