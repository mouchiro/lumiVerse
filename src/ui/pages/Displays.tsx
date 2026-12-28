import { useState } from "react";
import { STYLES } from "../../engine/styles";
import { useT, type Key } from "../../i18n";
import { targetDisplays } from "../../state/controller";
import { DEFAULT_PROFILE, useStore, type Bounds } from "../../state/store";
import { More, Panel, Select, Slider, Toggle } from "../components/controls";
import { OverlayButton } from "../components/OverlayButton";

const PLACES: [Key, Bounds][] = [
  ["displays.top", { x: 0.1, y: 0.05, width: 0.8, height: 0.4 }],
  ["displays.center", { x: 0.1, y: 0.3, width: 0.8, height: 0.4 }],
  ["displays.bottom", DEFAULT_PROFILE.bounds],
  ["displays.full", { x: 0, y: 0, width: 1, height: 1 }],
];

function OverlaySettings() {
  const t = useT();
  const { settings, set } = useStore();
  const o = settings.overlay;
  const patch = (p: Partial<typeof o>) => set({ overlay: { ...o, ...p } });
  return (
    <Panel title={t("window.title")} actions={<OverlayButton />}>
      <Toggle label={t("window.clickThrough")} checked={o.clickThrough} onChange={(clickThrough) => patch({ clickThrough })} />
      <p className="text-xs text-muted">{t("window.clickThroughHint")}</p>
      <Toggle label={t("window.onTop")} checked={o.alwaysOnTop} onChange={(alwaysOnTop) => patch({ alwaysOnTop, desktop: alwaysOnTop ? false : o.desktop })} />
      <Toggle label={t("window.desktop")} checked={o.desktop} onChange={(desktop) => patch({ desktop, alwaysOnTop: desktop ? false : o.alwaysOnTop })} />
      <Toggle label={t("window.idle")} checked={o.hideWhenIdle} onChange={(hideWhenIdle) => patch({ hideWhenIdle })} />
      <Toggle label={t("window.fullscreen")} checked={o.fullscreen} onChange={(fullscreen) => patch({ fullscreen })} />
    </Panel>
  );
}

export function Displays() {
  const t = useT();
  const store = useStore();
  const { monitors, profiles, palettes, settings, set, saveProfile } = store;
  const [selected, setSelected] = useState(monitors.find((m) => m.primary)?.id ?? monitors[0]?.id);
  const current = monitors.find((m) => m.id === selected) ?? monitors[0];
  const profile = current ? { ...DEFAULT_PROFILE, ...profiles[current.id] } : DEFAULT_PROFILE;
  const targets = new Set(targetDisplays(store).map((m) => m.id));

  const minX = Math.min(0, ...monitors.map((m) => m.x)), minY = Math.min(0, ...monitors.map((m) => m.y));
  const spanX = Math.max(1, ...monitors.map((m) => m.x + m.width)) - minX;
  const spanY = Math.max(1, ...monitors.map((m) => m.y + m.height)) - minY;
  const pct = (v: number) => `${v * 100}%`;

  return (
    <div className="grid items-start gap-4 xl:grid-cols-2">
      <div className="space-y-4">
        <Panel>
          <Select label={t("displays.mode")} value={settings.displayMode} options={[["single", t("displays.single")], ["all", t("displays.all")], ["custom", t("displays.custom")]]} onChange={(displayMode) => set({ displayMode })} />
          <div className="relative mx-auto mt-3 w-full" style={{ aspectRatio: spanX / spanY, maxWidth: `calc(16rem * ${spanX / spanY})` }}>
            {monitors.map((m, i) => {
              const b = { ...DEFAULT_PROFILE, ...profiles[m.id] }.bounds;
              return (
                <button key={m.id} aria-pressed={m.id === current?.id} onClick={() => { setSelected(m.id); if (settings.displayMode === "single") set({ singleDisplay: m.id }); }}
                  className={`absolute overflow-hidden rounded-md border bg-raised p-1 text-left text-xs ${m.id === current?.id ? "border-accent" : "border-line"}`}
                  style={{ left: pct((m.x - minX) / spanX), top: pct((m.y - minY) / spanY), width: pct(m.width / spanX), height: pct(m.height / spanY) }}>
                  <span className="block truncate">{i + 1}. {m.width} x {m.height}</span>
                  {m.primary && <span className="text-muted">{t("displays.primary")}</span>}
                  {targets.has(m.id) && <span className="absolute border border-accent" style={{ left: pct(b.x), top: pct(b.y), width: pct(b.width), height: pct(b.height) }} />}
                </button>
              );
            })}
          </div>
        </Panel>
        <OverlaySettings />
      </div>
      {current && (
        <Panel title={current.name}>
          {settings.displayMode !== "single" && <p className="mb-2 text-xs text-muted">{t("displays.independent")}</p>}
          {settings.displayMode === "custom" && <Toggle label={t("displays.enabled")} checked={profile.enabled} onChange={(enabled) => saveProfile(current.id, { enabled })} />}
          {settings.displayMode !== "single" && (
            <>
              <Select label={t("displays.style")} value={profile.styleId ?? ""} options={[["", t("displays.global")], ...STYLES.map((s) => [s.id, s.name] as [string, string])]} onChange={(v) => saveProfile(current.id, { styleId: v || null })} />
              <Select label={t("displays.palette")} value={profile.paletteId ?? ""} options={[["", t("displays.global")], ...palettes.map((p) => [p.id, p.name] as [string, string])]} onChange={(v) => saveProfile(current.id, { paletteId: v || null })} />
              <Toggle label={`${t("displays.fontSize")}: ${t("displays.global")}`} checked={profile.fontSize === null} onChange={(v) => saveProfile(current.id, { fontSize: v ? null : settings.look.typography.size })} />
              {profile.fontSize !== null && <Slider label={t("displays.fontSize")} value={profile.fontSize} min={40} max={200} onChange={(fontSize) => saveProfile(current.id, { fontSize })} />}
            </>
          )}
          <p className="mt-3 mb-2 text-sm font-semibold">{t("displays.position")}</p>
          <div className="mb-2 flex flex-wrap gap-2">{PLACES.map(([key, bounds]) => <button key={key} className="btn" onClick={() => saveProfile(current.id, { bounds })}>{t(key)}</button>)}</div>
          <More label={t("displays.precise")}>
          {([["x", "displays.left", 0, 90], ["y", "displays.topPct", 0, 90], ["width", "displays.width", 10, 100], ["height", "displays.height", 10, 100]] as const).map(([k, label, min, max]) => (
            <Slider key={k} label={t(label)} value={Math.round(profile.bounds[k] * 100)} min={min} max={max} onChange={(v) => saveProfile(current.id, { bounds: { ...profile.bounds, [k]: v / 100 } })} />
          ))}
          </More>
        </Panel>
      )}
    </div>
  );
}
