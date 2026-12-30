import { Download, Upload } from "lucide-react";
import { useEffect, useState } from "react";
import { useT } from "../../i18n";
import { call, native, saveFile } from "../../platform";
import { SHORTCUT_DEFAULTS, useStore, DEFAULT_SETTINGS, type Action } from "../../state/store";
import { Field, FileButton, Panel, Select, Slider, Tabs, Toggle } from "../components/controls";
import { About } from "./About";
import { Sources } from "./Sources";

function General() {
  const t = useT();
  const { settings, set, fail } = useStore();
  const [autostart, setAutostart] = useState(false);
  useEffect(() => {
    if (native) import("@tauri-apps/plugin-autostart").then((p) => p.isEnabled()).then(setAutostart).catch(fail);
  }, [fail]);
  const toggleAutostart = async (on: boolean) => {
    try {
      if (native) { const p = await import("@tauri-apps/plugin-autostart"); await (on ? p.enable() : p.disable()); }
      setAutostart(on);
    } catch (e) { fail(e); }
  };
  return (
    <Panel>
      <Select label={t("set.language")} value={settings.lang} options={[["en", "English"], ["fr", "Français"]]} onChange={(lang) => set({ lang })} />
      <Select label={t("set.theme")} value={settings.theme} options={[["dark", t("set.dark")], ["black", t("set.black")], ["light", t("set.light")]]} onChange={(theme) => set({ theme })} />
      <Toggle label={t("set.autostart")} checked={autostart} onChange={toggleAutostart} />
      <Toggle label={t("set.tray")} checked={settings.closeToTray} onChange={(closeToTray) => set({ closeToTray })} />
      <Toggle label={t("set.autoUpdate")} checked={settings.autoUpdate} onChange={(autoUpdate) => set({ autoUpdate })} />
      <Toggle label={t("set.restore")} checked={settings.restoreSession} onChange={(restoreSession) => set({ restoreSession })} />
    </Panel>
  );
}

function Lyrics() {
  const t = useT();
  const { settings, set, library, clearCache } = useStore();
  return (
    <Panel title={t("set.Lyrics")}>
      <Toggle label={t("set.autoPreset")} checked={settings.autoLoadPresets} onChange={(autoLoadPresets) => set({ autoLoadPresets })} />
      <Slider label={t("sync.global")} value={settings.globalOffset} min={-2} max={2} step={0.05} onChange={(globalOffset) => set({ globalOffset })} />
      <Toggle label={t("sync.estimate")} checked={settings.guessWords} onChange={(guessWords) => set({ guessWords })} />
      <Toggle label={t("set.online")} checked={settings.onlineLyrics} onChange={(onlineLyrics) => set({ onlineLyrics })} />
      <Field label={`${t("set.cache")}: ${library.filter((l) => l.source !== "import").length}`}>
        <button className="btn" onClick={clearCache}>{t("set.clearCache")}</button>
      </Field>
    </Panel>
  );
}

function Performance() {
  const t = useT();
  const { settings, set } = useStore();
  const p = settings.performance;
  const patch = (x: Partial<typeof p>) => set({ performance: { ...p, ...x } });
  return (
    <Panel title={t("set.Performance")}>
      <Toggle label={t("set.gpu")} checked={p.gpu} onChange={(gpu) => patch({ gpu })} />
      <Select label={t("set.fps")} value={String(p.fps)} options={["30", "60", "120"].map((v) => [v, v])} onChange={(v) => patch({ fps: Number(v) })} />
      <Slider label={t("set.quality")} value={p.quality} min={0.5} max={1} step={0.05} onChange={(quality) => patch({ quality })} />
      <Toggle label={t("set.energy")} checked={p.energySaver} onChange={(energySaver) => patch({ energySaver })} />
      <Toggle label={t("set.background")} checked={p.background} onChange={(background) => patch({ background })} />
    </Panel>
  );
}

function keysFrom(e: React.KeyboardEvent): string | null {
  if (["Control", "Shift", "Alt", "Meta"].includes(e.key)) return null;
  const key = e.code.replace(/^(Key|Digit)/, "").replace(/^Arrow/, "");
  return [e.ctrlKey && "Ctrl", e.altKey && "Alt", e.shiftKey && "Shift", e.metaKey && "Super", key].filter(Boolean).join("+");
}

function Shortcuts() {
  const t = useT();
  const { settings, set } = useStore();
  const [capture, setCapture] = useState<Action | null>(null);
  const all = settings.shortcuts;
  const patch = (a: Action, v: Partial<{ keys: string; enabled: boolean }>) => set({ shortcuts: { ...all, [a]: { ...all[a], ...v } } });
  return (
    <Panel actions={<button className="btn" onClick={() => set({ shortcuts: DEFAULT_SETTINGS.shortcuts })}>{t("set.defaults")}</button>}>
      {(Object.keys(SHORTCUT_DEFAULTS) as Action[]).map((a) => {
        const conflict = all[a].enabled && Object.entries(all).some(([k, v]) => k !== a && v.enabled && v.keys === all[a].keys);
        return (
          <div key={a} className="flex flex-wrap items-center gap-3 py-1 text-sm">
            <input type="checkbox" className="check" aria-label={t(`key.${a}`)} checked={all[a].enabled} onChange={(e) => patch(a, { enabled: e.target.checked })} />
            <span className="flex-1">{t(`key.${a}`)}</span>
            {conflict && <span role="alert" className="text-xs text-bad">{t("set.conflict")}</span>}
            <button className="btn w-48 justify-center font-mono" onClick={() => setCapture(a)} onBlur={() => setCapture(null)}
              onKeyDown={(e) => {
                if (capture !== a) return;
                e.preventDefault();
                e.stopPropagation();
                const keys = keysFrom(e);
                if (keys) { patch(a, { keys }); setCapture(null); }
              }}>
              {capture === a ? t("set.press") : all[a].keys}
            </button>
          </div>
        );
      })}
    </Panel>
  );
}

function Advanced() {
  const t = useT();
  const { backup, restore, reset, fail } = useStore();
  const [confirm, setConfirm] = useState(false);
  const [logs, setLogs] = useState("");
  useEffect(() => { call<string>("log_path").then((p) => p && setLogs(p)).catch(fail); }, [fail]);
  return (
    <Panel title={t("set.data")}>
      <div className="flex flex-wrap gap-2">
        <button className="btn" onClick={() => backup().then((d) => saveFile("lumiverse-backup.json", d)).catch(fail)}><Download size={14} /> {t("set.backup")}</button>
        <FileButton accept=".json" onFile={(f) => f.text().then(restore).catch(fail)}><Upload size={14} /> {t("set.restoreBackup")}</FileButton>
        <button className="btn" onClick={() => setConfirm(true)}>{t("set.reset")}</button>
      </div>
      {confirm && (
        <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
          <span>{t("set.resetConfirm")}</span>
          <button className="btn-primary" onClick={() => { reset(); setConfirm(false); }}>{t("set.reset")}</button>
          <button className="btn" onClick={() => setConfirm(false)}>{t("act.cancel")}</button>
        </div>
      )}
      {logs && <p className="mt-3 text-xs break-all text-muted select-text">{t("set.logs")}: {logs}</p>}
    </Panel>
  );
}

export function Settings() {
  const t = useT();
  const [tab, setTab] = useState<"general" | "music" | "shortcuts" | "advanced">("general");
  return (
    <div className="space-y-4">
      <Tabs value={tab} onChange={setTab} options={[["general", t("set.General")], ["music", t("set.music")], ["shortcuts", t("set.Shortcuts")], ["advanced", t("set.Advanced")]]} />
      {tab === "general" && <div className="grid items-start gap-4 xl:grid-cols-2"><General /><Lyrics /></div>}
      {tab === "music" && <Sources />}
      {tab === "shortcuts" && <Shortcuts />}
      {tab === "advanced" && <div className="grid items-start gap-4 xl:grid-cols-2"><Performance /><Advanced /><About /></div>}
    </div>
  );
}
