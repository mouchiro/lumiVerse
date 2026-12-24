import { Halo } from "../components/Halo";
import { useState } from "react";
import { CATEGORIES, paramsFor, styleById, STYLES } from "../../engine/styles";
import { useT } from "../../i18n";
import { useStore } from "../../state/store";
import { Empty, Panel, Select, Slider, Toggle } from "../components/controls";
import { Presets } from "../components/Presets";
import { Preview } from "../components/Preview";
import { StyleCard } from "../components/StyleCard";

export function Styles() {
  const t = useT();
  const { settings, favorites, set, setLook } = useStore();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const style = styleById(settings.look.styleId);
  const values = paramsFor(style, settings.look.styleParams[style.id]);
  const sw = settings.switching;
  const setSwitch = (p: Partial<typeof sw>) => set({ switching: { ...sw, ...p } });
  const shown = STYLES.filter((s) => s.name.toLowerCase().includes(query.toLowerCase()))
    .filter((s) => filter === "all" || (filter === "favorites" ? favorites.includes(s.id) : s.category === filter));
  return (
    <div className="grid items-start gap-4 xl:grid-cols-[1fr_28rem]">
      <div>
        <div className="mb-3 flex flex-wrap gap-2">
          <input className="input flex-1" type="search" placeholder={t("styles.search")} aria-label={t("styles.search")} value={query} onChange={(e) => setQuery(e.target.value)} />
          <select className="input" aria-label={t("styles.all")} value={filter} onChange={(e) => setFilter(e.target.value)}>
            <option value="all">{t("styles.all")}</option>
            <option value="favorites">{t("styles.favorites")}</option>
            {CATEGORIES.map((c) => <option key={c} value={c}>{t(`cat.${c}`)}</option>)}
          </select>
        </div>
        {shown.length ? <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">{shown.map((s) => <StyleCard key={s.id} id={s.id} />)}</div> : <Empty>{t("home.noFavorites")}</Empty>}
      </div>
      <div className="space-y-4 xl:sticky xl:top-0">
        <Preview />
        <Halo className="" />
        <Panel title={`${t("styles.params")}: ${style.name}`}>
          {style.params.map((p) => (
            <Slider key={p.key} label={t(`param.${p.key}`)} value={values[p.key]} min={p.min} max={p.max} step={p.step}
              onChange={(v) => setLook({ styleParams: { ...settings.look.styleParams, [style.id]: { ...values, [p.key]: v } } })} />
          ))}
        </Panel>
        <Panel title={t("styles.switching")}>
          <Select label={t("styles.mode")} value={sw.mode} options={[["off", t("styles.off")], ["sequential", t("styles.sequential")], ["random", t("styles.random")]]} onChange={(mode) => setSwitch({ mode })} />
          <Select label={t("styles.every")} value={sw.every} options={[["song", t("styles.everySong")], ["lines", t("styles.everyLines")]]} onChange={(every) => setSwitch({ every })} />
          {sw.every === "lines" && <Slider label={t("styles.lines")} value={sw.lines} min={1} max={32} onChange={(lines) => setSwitch({ lines })} />}
          <Select label={t("styles.transition")} value={sw.transition} options={[["fade", t("styles.fade")], ["zoom", t("styles.zoom")], ["slide", t("styles.slide")]]} onChange={(transition) => setSwitch({ transition })} />
          <Toggle label={t("styles.favOnly")} checked={sw.favoritesOnly} onChange={(favoritesOnly) => setSwitch({ favoritesOnly })} />
        </Panel>
        <Presets />
      </div>
    </div>
  );
}
