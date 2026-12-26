import { Copy, Download, Pencil, Plus, Trash2, Upload, X } from "lucide-react";
import { useState } from "react";
import { isHex, type ColorMode } from "../../core/color";
import { GLOW_PRESETS } from "../../core/defaults";
import type { Palette } from "../../core/types";
import { useT } from "../../i18n";
import { saveFile } from "../../platform";
import { applyColorMode } from "../../state/controller";
import { paletteFromRow, paletteToRow, uid, useStore } from "../../state/store";
import { ColorInput, FileButton, Panel, Select, Slider, Toggle } from "../components/controls";
import { Backdrop } from "../components/Backdrop";
import { Halo } from "../components/Halo";
import { Preview } from "../components/Preview";

export function Colors() {
  const t = useT();
  const { settings, palettes, set, setLook, setGlow, savePalette, deletePalette, fail } = useStore();
  const { palette, glow, backgroundOpacity } = settings.look;
  const [name, setName] = useState("");
  const [editing, setEditing] = useState<string | null>(null);

  const edit = (patch: Partial<Palette>) => {
    set({ colorMode: "manual" });
    setLook({ palette: { ...palette, ...patch, id: "custom", name: "Custom" } });
  };
  const add = async (p: Palette) => {
    const next = { ...p, id: uid() };
    if (!(await savePalette(next))) fail(t("error.paletteLimit"));
  };
  const load = async (file: File) => {
    try {
      const rows = JSON.parse(await file.text()).palettes;
      if (!Array.isArray(rows)) throw new Error(t("error.invalid"));
      for (const row of rows) {
        const p = paletteFromRow(row);
        if (!p) throw new Error(t("error.invalid"));
        await add(p);
      }
    } catch (e) { fail(e); }
  };
  const custom = palettes.filter((p) => !p.builtin);
  const modes: ColorMode[] = ["manual", "artwork", "wallpaper", "dominant", "complementary", "random"];

  return (
    <div className="grid items-start gap-4 xl:grid-cols-2">
      <Halo />
      <Backdrop />
      <Panel className="xl:col-span-2" title={t("colors.gallery")}>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {palettes.map((p) => (
            <button key={p.id} aria-pressed={palette.id === p.id} onClick={() => { set({ colorMode: "manual" }); setLook({ palette: p }); }}
              className={`flex h-20 flex-col justify-between rounded-xl border p-2 text-left ${palette.id === p.id ? "border-accent" : "border-line"}`} style={{ background: p.background }}>
              <span className="text-lg font-bold" style={{ color: p.highlight }}>Aa <span style={{ color: p.primary }}>Aa</span></span>
              <span className="flex items-center justify-between text-xs text-white">
                {p.name}
                <span className="flex gap-1">{[p.primary, p.highlight, p.secondary].map((c, i) => <span key={i} className="size-3 rounded-full" style={{ background: c }} />)}</span>
              </span>
            </button>
          ))}
        </div>
      </Panel>
      <div className="space-y-4">
        <Panel title={`${t("colors.saved")} (${custom.length}/20)`} actions={
          <>
            <FileButton accept=".json" onFile={load}><Upload size={14} /> {t("act.import")}</FileButton>
            <button className="btn" disabled={!custom.length} onClick={() => saveFile("lumiverse-palettes.json", JSON.stringify({ palettes: custom.map(paletteToRow) }, null, 2)).catch(fail)}><Download size={14} /> {t("act.export")}</button>
          </>
        }>
          <ul className="space-y-1">
            {palettes.map((p) => (
              <li key={p.id} className="flex items-center gap-2">
                <span className="flex">{[p.primary, p.highlight, p.secondary, p.background].map((c, i) => <span key={i} className="size-4 border border-line" style={{ background: c }} />)}</span>
                {editing === p.id ? (
                  <input autoFocus className="input flex-1" aria-label={t("colors.name")} defaultValue={p.name}
                    onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }}
                    onBlur={(e) => { savePalette({ ...p, name: e.target.value.trim() || p.name }); setEditing(null); }} />
                ) : (
                  <button className={`flex-1 truncate text-left text-sm hover:underline ${palette.id === p.id ? "text-accent" : ""}`} onClick={() => { set({ colorMode: "manual" }); setLook({ palette: p }); }}>{p.name}</button>
                )}
                {!p.builtin && <button className="btn-icon" aria-label={`${t("act.rename")} ${p.name}`} title={t("act.rename")} onClick={() => setEditing(p.id)}><Pencil size={14} /></button>}
                <button className="btn-icon" aria-label={`${t("act.duplicate")} ${p.name}`} title={t("act.duplicate")} onClick={() => add({ ...p, name: `${p.name} 2` })}><Copy size={14} /></button>
                {!p.builtin && <button className="btn-icon" aria-label={`${t("act.delete")} ${p.name}`} title={t("act.delete")} onClick={() => deletePalette(p.id)}><Trash2 size={14} /></button>}
              </li>
            ))}
          </ul>
        </Panel>
        <Panel title={t("colors.editor")}>
          <Select label={t("colors.auto")} value={settings.colorMode} options={modes.map((m) => [m, t(`colors.${m}`)])} onChange={(m) => applyColorMode(m).catch(fail)} />
          <ColorInput label={t("colors.primary")} value={palette.primary} onChange={(primary) => edit({ primary })} />
          <ColorInput label={t("colors.secondary")} value={palette.secondary} onChange={(secondary) => edit({ secondary })} />
          <ColorInput label={t("colors.highlight")} value={palette.highlight} onChange={(highlight) => edit({ highlight })} />
          <ColorInput label={t("colors.background")} value={palette.background} onChange={(background) => edit({ background })} />
          <Slider label={t("colors.opacity")} value={backgroundOpacity} min={0} max={1} step={0.05} onChange={(v) => setLook({ backgroundOpacity: v })} />
          <p className="mt-3 text-sm text-muted">{t("colors.gradient")}</p>
          <div className="my-2 flex h-4 gap-0.5 overflow-hidden rounded-sm">
            {(palette.gradient.length > 1 ? palette.gradient : [palette.highlight, palette.secondary]).filter(isHex).map((c, i) => <span key={i} className="flex-1" style={{ background: c }} />)}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {palette.gradient.map((c, i) => (
              <span key={i} className="flex items-center">
                <input type="color" className="swatch" aria-label={`${t("colors.gradient")} ${i + 1}`} value={c} onChange={(e) => edit({ gradient: palette.gradient.map((x, k) => (k === i ? e.target.value : x)) })} />
                {palette.gradient.length > 2 && <button className="btn-icon" aria-label={t("colors.removeStop")} onClick={() => edit({ gradient: palette.gradient.filter((_, k) => k !== i) })}><X size={12} /></button>}
              </span>
            ))}
            <button className="btn" disabled={palette.gradient.length >= 5} onClick={() => edit({ gradient: [...palette.gradient, palette.highlight] })}><Plus size={14} /> {t("colors.addStop")}</button>
          </div>
          <div className="mt-3 flex gap-2">
            <input className="input flex-1" placeholder={t("colors.name")} aria-label={t("colors.name")} value={name} onChange={(e) => setName(e.target.value)} />
            <button className="btn" disabled={!name.trim()} onClick={() => { add({ ...palette, name: name.trim() }); setName(""); }}>{t("colors.saveAs")}</button>
          </div>
        </Panel>
      </div>
      <div className="space-y-4 xl:sticky xl:top-0">
        <Preview />
        <Panel title={t("colors.glow")} actions={GLOW_PRESETS.map((p) => <button key={p.id} className="btn" onClick={() => setGlow({ ...p.glow, enabled: true })}>{p.name}</button>)}>
          <Toggle label={t("glow.enabled")} checked={glow.enabled} onChange={(enabled) => setGlow({ enabled })} />
          <Slider label={t("glow.brightness")} value={glow.brightness} min={0} max={200} onChange={(brightness) => setGlow({ brightness })} />
          <Slider label={t("glow.width")} value={glow.width} min={0} max={300} onChange={(width) => setGlow({ width })} />
          <Slider label={t("glow.speed")} value={glow.speed} min={0} max={20} onChange={(speed) => setGlow({ speed })} />
          <Slider label={t("glow.blur")} value={glow.blur} min={0} max={200} onChange={(blur) => setGlow({ blur })} />
          <Slider label={t("glow.particles")} value={glow.particles} min={0} max={100} onChange={(particles) => setGlow({ particles })} />
          <Select label={t("glow.balance")} value={glow.balance} options={[["main", t("glow.main")], ["balanced", t("glow.balanced")], ["secondary", t("glow.secondary")]]} onChange={(balance) => setGlow({ balance })} />
        </Panel>
      </div>
    </div>
  );
}
