import { Copy, Download, Pencil, Trash2, Upload } from "lucide-react";
import { useState } from "react";
import { DEFAULT_LOOK, type PresetConfig } from "../../core/defaults";
import { useT } from "../../i18n";
import { saveFile } from "../../platform";
import { uid, useStore, validate } from "../../state/store";
import { FileButton, Panel } from "./controls";

export function Presets() {
  const t = useT();
  const { presets, settings, savePreset, deletePreset, applyPreset, restoreDefaultPresets, fail } = useStore();
  const [name, setName] = useState("");
  const [editing, setEditing] = useState<string | null>(null);

  const create = () => {
    if (!name.trim()) return;
    savePreset({ id: uid(), name: name.trim(), styleId: settings.look.styleId, paletteId: settings.look.palette.id, look: settings.look });
    setName("");
  };
  const load = async (file: File) => {
    try {
      const data = JSON.parse(await file.text());
      const list: PresetConfig[] = data.presets;
      if (!Array.isArray(list)) throw new Error(t("error.invalid"));
      for (const p of list) await savePreset({ id: uid(), name: String(p.name), styleId: String(p.styleId), paletteId: String(p.paletteId), look: validate(DEFAULT_LOOK, p.look) });
    } catch (e) { fail(e); }
  };

  return (
    <Panel title={t("styles.presets")} actions={
      <>
        <FileButton accept=".json" onFile={load}><Upload size={14} /> {t("act.import")}</FileButton>
        <button className="btn" onClick={() => saveFile("lumiverse-presets.json", JSON.stringify({ presets }, null, 2)).catch(fail)}><Download size={14} /> {t("act.export")}</button>
      </>
    }>
      <ul className="space-y-1">
        {presets.map((p) => (
          <li key={p.id} className="flex items-center gap-1">
            {editing === p.id ? (
              <input autoFocus className="input flex-1" aria-label={t("styles.presetName")} defaultValue={p.name}
                onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }}
                onBlur={(e) => { savePreset({ ...p, name: e.target.value.trim() || p.name }); setEditing(null); }} />
            ) : (
              <button className="flex-1 truncate py-1 text-left text-sm hover:underline" onClick={() => applyPreset(p.id)}>{p.name}</button>
            )}
            <button className="btn-icon" title={t("act.save")} aria-label={`${t("act.save")} ${p.name}`} onClick={() => savePreset({ ...p, look: settings.look, styleId: settings.look.styleId, paletteId: settings.look.palette.id })}><Upload size={14} /></button>
            <button className="btn-icon" title={t("act.rename")} aria-label={`${t("act.rename")} ${p.name}`} onClick={() => setEditing(p.id)}><Pencil size={14} /></button>
            <button className="btn-icon" title={t("act.duplicate")} aria-label={`${t("act.duplicate")} ${p.name}`} onClick={() => savePreset({ ...p, id: uid(), name: `${p.name} 2` })}><Copy size={14} /></button>
            <button className="btn-icon" title={t("act.delete")} aria-label={`${t("act.delete")} ${p.name}`} onClick={() => deletePreset(p.id)}><Trash2 size={14} /></button>
          </li>
        ))}
      </ul>
      <div className="mt-3 flex gap-2">
        <input className="input flex-1" placeholder={t("styles.presetName")} aria-label={t("styles.presetName")} value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && create()} />
        <button className="btn" disabled={!name.trim()} onClick={create}>{t("act.create")}</button>
      </div>
      <button className="btn mt-2" onClick={restoreDefaultPresets}>{t("act.restoreDefaults")}</button>
    </Panel>
  );
}
