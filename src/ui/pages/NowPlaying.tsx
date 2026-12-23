import { RefreshCw } from "lucide-react";
import { useEffect, useRef } from "react";
import { trackKey } from "../../core/providers";
import { lineIndexAt, lyricTime } from "../../core/sync";
import { STYLES } from "../../engine/styles";
import { useT } from "../../i18n";
import { clock, resolveLyrics } from "../../state/controller";
import { useStore } from "../../state/store";
import { Empty, Field, Panel, Select } from "../components/controls";
import { Preview } from "../components/Preview";
import { OverlayButton, TrackCard } from "./Home";

function LineList() {
  const lyrics = useStore((s) => s.lyrics);
  const list = useRef<HTMLOListElement>(null);
  useEffect(() => {
    let current = -2;
    const id = setInterval(() => {
      if (!lyrics || !list.current) return;
      const i = lineIndexAt(lyrics.lines, lyricTime(lyrics, clock.position()));
      if (i === current) return;
      list.current.children[current]?.classList.remove("text-fg", "font-semibold");
      const el = list.current.children[i] as HTMLElement | undefined;
      el?.classList.add("text-fg", "font-semibold");
      if (el) list.current.scrollTop = el.offsetTop - list.current.clientHeight / 2;
      current = i;
    }, 150);
    return () => clearInterval(id);
  }, [lyrics]);
  if (!lyrics) return null;
  return <ol ref={list} className="relative max-h-64 space-y-1 overflow-y-auto text-sm text-muted">{lyrics.lines.map((l, i) => <li key={i}>{l.text}</li>)}</ol>;
}

export function NowPlaying() {
  const t = useT();
  const { playback, lyrics, lyricsStatus, lyricsSource, settings, presets, set, setLook, go } = useStore();
  const key = playback ? trackKey(playback.track) : "";
  return (
    <div className="grid gap-4 xl:grid-cols-[3fr_2fr]">
      <div className="space-y-4">
        <Panel><TrackCard /></Panel>
        <Preview live />
        <Panel>
          <Select label={t("displays.style")} value={settings.look.styleId} options={STYLES.map((s) => [s.id, s.name])} onChange={(styleId) => setLook({ styleId })} />
          <div className="mt-2"><OverlayButton /></div>
        </Panel>
      </div>
      <Panel title={t("now.lyrics")} actions={playback && (
        <>
          <button className="btn" onClick={() => resolveLyrics(true)}><RefreshCw size={14} /> {t("act.search")}</button>
          <button className="btn" onClick={() => go(lyrics ? `import:${key}` : "import")}>{t("now.edit")}</button>
        </>
      )}>
        {lyrics ? (
          <>
            <p className="mb-2 text-xs text-muted">{t(lyrics.lines.every((l) => l.exactWords) ? "now.exact" : "now.estimated")}. {t("now.source")}: {lyricsSource}</p>
            <LineList />
          </>
        ) : (
          <Empty>{t(!playback ? "status.noPlayer" : lyricsStatus === "loading" ? "status.loading" : lyricsStatus === "offline" ? "status.offline" : "status.missing")}</Empty>
        )}
        {playback && (
          <div className="mt-4 border-t border-line pt-3">
            <Field label={t("now.offset")}>
              <input type="number" step={0.1} className="input w-24" value={settings.offsets[key] ?? 0} onChange={(e) => set({ offsets: { ...settings.offsets, [key]: Number(e.target.value) || 0 } })} />
            </Field>
            <Select label={t("now.preset")} value={settings.songPresets[key] ?? ""} options={[["", t("now.none")], ...presets.map((p) => [p.id, p.name] as [string, string])]}
              onChange={(id) => {
                const songPresets = { ...settings.songPresets };
                if (id) songPresets[key] = id; else delete songPresets[key];
                set({ songPresets });
                if (id) useStore.getState().applyPreset(id);
              }} />
          </div>
        )}
      </Panel>
    </div>
  );
}
