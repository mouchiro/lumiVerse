import { Eye, Play, Square } from "lucide-react";
import { styleById } from "../../engine/styles";
import { useT } from "../../i18n";
import { runAction } from "../../state/controller";
import { useStore } from "../../state/store";
import { Empty, Panel } from "../components/controls";
import { Dots } from "../components/Dots";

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
      <section className="relative min-h-64 overflow-hidden lg:col-span-2">
        <Dots className="absolute top-0 right-0 h-full w-3/5" />
        <div className="relative">
          <h1 className="display text-6xl leading-none xl:text-7xl">{t("home.title1")}<br /><span className="text-accent">{t("home.title2")}</span></h1>
          <p className={`mt-3 max-w-md text-sm text-muted ${playback ? "truncate" : ""}`}>{playback ? `${playback.track.title}  |  ${playback.track.artist}` : t("home.nothingHint")}</p>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <OverlayButton />
            <button className="btn" onClick={() => go("now")}><Eye size={15} /> {t("home.open")}</button>
          </div>
          <p className="mt-3 text-sm text-muted">
            {t("home.style")}: <button className="text-fg underline" onClick={() => go("styles")}>{styleById(settings.look.styleId).name}</button>
            <span className="ml-4">{t("home.connection")}: <button className="text-fg underline" onClick={() => go("sources")}>{playback?.sourceName ?? t("status.disconnected")}</button></span>
          </p>
        </div>
      </section>
      <section className="lg:col-span-2">
        <h2 className="display mb-3 text-2xl">{t("home.yourPresets")}</h2>
        <div className="flex gap-4 overflow-x-auto pb-2">
          {recentPresets.map((p) => (
            <button key={p.id} className="group w-40 shrink-0 text-left" onClick={() => applyPreset(p.id)}>
              <span className="relative block aspect-square overflow-hidden rounded-xl border border-line group-hover:border-accent" style={{ background: p.look.palette.background }}>
                <span className="absolute inset-0 opacity-50" style={{ backgroundImage: `radial-gradient(${p.look.palette.highlight} 2.2px, transparent 2.6px)`, backgroundSize: "9px 9px" }} />
                <span className="display absolute bottom-2 left-3 text-4xl" style={{ color: p.look.palette.primary }}>Aa</span>
              </span>
              <span className="mt-2 block truncate text-sm">{p.name}</span>
            </button>
          ))}
        </div>
      </section>
      <Panel title={t("home.favorites")}>
        {favorites.length ? (
          <div className="flex flex-wrap gap-2">{favorites.map((id) => <button key={id} className="btn" onClick={() => setLook({ styleId: id })}>{styleById(id).name}</button>)}</div>
        ) : <Empty>{t("home.noFavorites")}</Empty>}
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
