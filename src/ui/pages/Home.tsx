import { Eye, Music2, Play, Square } from "lucide-react";
import { useEffect, useRef } from "react";
import { formatClock } from "../../core/parsers";
import { styleById } from "../../engine/styles";
import { useT } from "../../i18n";
import { clock, runAction } from "../../state/controller";
import { useStore } from "../../state/store";
import { Empty, Panel } from "../components/controls";

export function Progress() {
  const duration = useStore((s) => s.playback?.track.duration ?? 0);
  const bar = useRef<HTMLDivElement>(null);
  const label = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const id = setInterval(() => {
      const p = clock.position();
      if (bar.current) bar.current.style.width = `${duration ? (p / duration) * 100 : 0}%`;
      if (label.current) label.current.textContent = formatClock(p).slice(0, 5);
    }, 200);
    return () => clearInterval(id);
  }, [duration]);
  return (
    <div className="flex items-center gap-3 text-xs tabular-nums text-muted">
      <span ref={label}>00:00</span>
      <div className="h-1 flex-1 rounded-sm bg-raised"><div ref={bar} className="h-full rounded-sm bg-accent" /></div>
      <span>{formatClock(duration).slice(0, 5)}</span>
    </div>
  );
}

export function TrackCard() {
  const t = useT();
  const playback = useStore((s) => s.playback);
  const art = playback?.track.artwork;
  return (
    <div className="flex gap-4">
      <div className="grid size-28 shrink-0 place-items-center overflow-hidden rounded-lg bg-raised text-muted">
        {art ? <img src={art} alt="" className="size-full object-cover" /> : <Music2 />}
      </div>
      <div className="min-w-0 flex-1 self-center">
        <p className="truncate text-xl font-bold">{playback?.track.title ?? t("home.nothing")}</p>
        <p className="mb-3 truncate text-sm text-muted">
          {playback ? `${playback.track.artist}  |  ${playback.sourceName}  |  ${t(playback.playing ? "status.playing" : "status.paused")}` : t("home.nothingHint")}
        </p>
        <Progress />
      </div>
    </div>
  );
}

export function OverlayButton() {
  const t = useT();
  const visible = useStore((s) => s.settings.overlay.visible);
  return (
    <button className="btn-primary" onClick={() => runAction("toggle_lyrics")}>
      {visible ? <Square size={15} /> : <Play size={15} />} {t(visible ? "act.stop" : "act.start")}
    </button>
  );
}

export function Home() {
  const t = useT();
  const { settings, favorites, library, presets, playback, go, applyPreset, setLook } = useStore();
  const imported = library.filter((l) => l.source === "import" || l.source === "edited").slice(0, 5);
  const recentPresets = (settings.recentPresets.length ? settings.recentPresets : presets.map((p) => p.id)).map((id) => presets.find((p) => p.id === id)).filter((p) => !!p).slice(0, 4);
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Panel className="lg:col-span-2">
        <TrackCard />
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <OverlayButton />
          <button className="btn" onClick={() => go("now")}><Eye size={15} /> {t("act.preview")}</button>
          <span className="ml-auto text-sm text-muted">
            {t("home.style")}: <button className="text-fg underline" onClick={() => go("styles")}>{styleById(settings.look.styleId).name}</button>
            <span className="mx-3">{t("home.connection")}: <button className="text-fg underline" onClick={() => go("sources")}>{playback?.sourceName ?? t("status.disconnected")}</button></span>
          </span>
        </div>
      </Panel>
      <Panel title={t("home.favorites")}>
        {favorites.length ? (
          <div className="flex flex-wrap gap-2">{favorites.map((id) => <button key={id} className="btn" onClick={() => setLook({ styleId: id })}>{styleById(id).name}</button>)}</div>
        ) : <Empty>{t("home.noFavorites")}</Empty>}
      </Panel>
      <Panel title={t("home.presets")}>
        <div className="flex flex-wrap gap-2">{recentPresets.map((p) => <button key={p.id} className="btn" onClick={() => applyPreset(p.id)}>{p.name}</button>)}</div>
      </Panel>
      <Panel title={t("home.recent")}>
        {settings.recent.length ? (
          <ul className="space-y-1 text-sm">{settings.recent.slice(0, 5).map((r) => <li key={r.title + r.artist} className="truncate">{r.title} <span className="text-muted">{r.artist}</span></li>)}</ul>
        ) : <Empty>{t("home.noRecent")}</Empty>}
      </Panel>
      <Panel title={t("home.imported")} actions={<button className="btn" onClick={() => go("import")}>{t("act.import")}</button>}>
        {imported.length ? (
          <ul className="space-y-1 text-sm">{imported.map((l) => <li key={l.id} className="truncate"><button className="hover:underline" onClick={() => go(`import:${l.id}`)}>{l.title} <span className="text-muted">{l.artist}</span></button></li>)}</ul>
        ) : <Empty>{t("home.noImported")}</Empty>}
      </Panel>
    </div>
  );
}
