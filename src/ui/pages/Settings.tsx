import { Download, Upload } from "lucide-react";
import { useEffect, useState } from "react";
import { useT } from "../../i18n";
import { call, native, saveFile } from "../../platform";
import { SHORTCUT_DEFAULTS, useStore, DEFAULT_SETTINGS, type Action } from "../../state/store";
import { importFont, useFonts, BUILTIN_FONTS } from "../fonts";
import { Field, FileButton, Panel, Select, Slider, Toggle } from "../components/controls";
import { Preview } from "../components/Preview";
import { OverlaySettings } from "./Displays";

const SECTIONS = ["General", "Appearance", "Playback", "Lyrics", "Animations", "Performance", "Displays", "Privacy", "Shortcuts", "Advanced"] as const;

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
      <Toggle label={t("set.restore")} checked={settings.restoreSession} onChange={(restoreSession) => set({ restoreSession })} />
      <button className="btn mt-3" onClick={() => set({ onboarded: false })}>{t("set.onboarding")}</button>
    </Panel>
  );
}

function Appearance() {
  const t = useT();
  const { settings, setTypography: patch, fail } = useStore();
  const ty = settings.look.typography;
  const custom = useFonts();
  const fonts: [string, string][] = [...BUILTIN_FONTS, ...custom.map((n) => [`'${n}'`, n] as [string, string])];
  const range = (label: Parameters<typeof t>[0], key: "weight" | "size" | "letterSpacing" | "lineSpacing" | "wordSpacing" | "outline" | "shadow" | "opacity" | "maxWidth" | "margin", min: number, max: number, step = 1) =>
    <Slider label={t(label)} value={ty[key]} min={min} max={max} step={step} onChange={(v) => patch({ [key]: v })} />;
  return (
    <div className="grid items-start gap-4 xl:grid-cols-2">
      <Panel>
        <Select label={t("set.font")} value={ty.family} options={fonts} onChange={(family) => patch({ family })} />
        <FileButton accept=".ttf,.otf,.woff,.woff2" onFile={(f) => importFont(f).then((n) => patch({ family: `'${n}'` })).catch(fail)}><Upload size={14} /> {t("set.importFont")}</FileButton>
        {range("set.weight", "weight", 100, 900, 100)}
        {range("set.size", "size", 40, 200)}
        <Toggle label={t("set.italic")} checked={ty.italic} onChange={(italic) => patch({ italic })} />
        <Select label={t("set.case")} value={ty.textCase} options={[["none", t("set.caseNone")], ["upper", t("set.upper")], ["lower", t("set.lower")]]} onChange={(textCase) => patch({ textCase })} />
        {range("set.letterSpacing", "letterSpacing", -5, 20)}
        {range("set.lineSpacing", "lineSpacing", 0.8, 2, 0.05)}
        {range("set.wordSpacing", "wordSpacing", -10, 80)}
        {range("set.outline", "outline", 0, 10, 0.5)}
        {range("set.shadow", "shadow", 0, 40)}
        {range("set.opacity", "opacity", 0.1, 1, 0.05)}
        <Select label={t("set.align")} value={ty.align} options={[["left", t("set.left")], ["center", t("set.center")], ["right", t("set.right")]]} onChange={(align) => patch({ align })} />
        <Toggle label={t("set.highlight")} checked={ty.highlightWord} onChange={(highlightWord) => patch({ highlightWord })} />
        <Toggle label={t("set.contrast")} checked={ty.minContrast} onChange={(minContrast) => patch({ minContrast })} />
        <Toggle label={t("set.autoScale")} checked={ty.autoScale} onChange={(autoScale) => patch({ autoScale })} />
        {range("set.maxWidth", "maxWidth", 30, 100)}
        {range("set.margin", "margin", 0, 20)}
      </Panel>
      <Preview />
    </div>
  );
}

function Lyrics() {
  const t = useT();
  const { settings, set, library, clearCache } = useStore();
  return (
    <Panel>
      <Slider label={t("sync.global")} value={settings.globalOffset} min={-2} max={2} step={0.05} onChange={(globalOffset) => set({ globalOffset })} />
      <Toggle label={t("sync.estimate")} checked={settings.estimateWords} onChange={(estimateWords) => set({ estimateWords })} />
      <Toggle label={t("set.online")} checked={settings.onlineLyrics} onChange={(onlineLyrics) => set({ onlineLyrics })} />
      <Field label={`${t("set.cache")}: ${library.filter((l) => l.source !== "import").length}`}>
        <button className="btn" onClick={clearCache}>{t("set.clearCache")}</button>
      </Field>
    </Panel>
  );
}

function Animations() {
  const t = useT();
  const { settings, setAnimation: patch } = useStore();
  const a = settings.look.animation;
  return (
    <div className="grid items-start gap-4 xl:grid-cols-2">
      <Panel>
        <Slider label={t("set.speed")} value={a.speed} min={0.25} max={3} step={0.05} onChange={(speed) => patch({ speed })} />
        <Slider label={t("set.transition")} value={a.transition} min={0.05} max={1.5} step={0.05} onChange={(transition) => patch({ transition })} />
        <Slider label={t("set.intensity")} value={a.intensity} min={0} max={2} step={0.05} onChange={(intensity) => patch({ intensity })} />
        <Slider label={t("set.maxWords")} value={a.maxWords} min={1} max={30} onChange={(maxWords) => patch({ maxWords })} />
        <Slider label={t("set.maxLines")} value={a.maxLines} min={1} max={7} onChange={(maxLines) => patch({ maxLines })} />
        <Select label={t("set.direction")} value={a.direction} options={[["left", t("set.left")], ["right", t("set.right")], ["up", t("set.up")], ["down", t("set.down")]]} onChange={(direction) => patch({ direction })} />
        <Toggle label={t("set.particles")} checked={a.particles} onChange={(particles) => patch({ particles })} />
      </Panel>
      <Preview />
    </div>
  );
}

function Performance() {
  const t = useT();
  const { settings, set } = useStore();
  const p = settings.performance;
  const patch = (x: Partial<typeof p>) => set({ performance: { ...p, ...x } });
  return (
    <Panel>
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
    <Panel>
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
  const { settings, set } = useStore();
  const [section, setSection] = useState<(typeof SECTIONS)[number]>("General");
  return (
    <div>
      <div className="mb-4 flex flex-wrap gap-1" role="tablist">
        {SECTIONS.map((s) => (
          <button key={s} role="tab" aria-selected={s === section} className={`btn ${s === section ? "border-accent text-accent" : ""}`} onClick={() => setSection(s)}>{t(`set.${s}`)}</button>
        ))}
      </div>
      {section === "General" && <General />}
      {section === "Appearance" && <Appearance />}
      {section === "Playback" && <Panel><Toggle label={t("set.autoPreset")} checked={settings.autoLoadPresets} onChange={(autoLoadPresets) => set({ autoLoadPresets })} /><Toggle label={t("window.idle")} checked={settings.overlay.hideWhenIdle} onChange={(hideWhenIdle) => set({ overlay: { ...settings.overlay, hideWhenIdle } })} /></Panel>}
      {section === "Lyrics" && <Lyrics />}
      {section === "Animations" && <Animations />}
      {section === "Performance" && <Performance />}
      {section === "Displays" && <OverlaySettings />}
      {section === "Privacy" && <Panel><div className="space-y-2 text-sm">{([1, 2, 3, 4] as const).map((n) => <p key={n}>{t(`set.privacy${n}`)}</p>)}</div></Panel>}
      {section === "Shortcuts" && <Shortcuts />}
      {section === "Advanced" && <Advanced />}
    </div>
  );
}
