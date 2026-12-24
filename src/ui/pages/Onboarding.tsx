import { useState } from "react";
import { PALETTES } from "../../core/defaults";
import { useT } from "../../i18n";
import { os } from "../../platform";
import { useStore } from "../../state/store";
import { Panel, Select } from "../components/controls";
import { Preview } from "../components/Preview";
import { Sources } from "./Sources";

const STEPS = ["onb.welcome", "onb.music", "onb.display", "onb.preview", "onb.custom"] as const;
const PICKS = ["glide", "stomp", "highlighter", "constellation", "prism", "fisheye"];

export function Onboarding() {
  const t = useT();
  const { settings, monitors, set, setLook } = useStore();
  const [step, setStep] = useState(0);
  const finish = () => { set({ onboarded: true }); useStore.getState().go("home"); };
  return (
    <div className="mx-auto max-w-4xl space-y-4 p-6">
      <p className="text-xs text-muted">{step + 1} / {STEPS.length}</p>
      <h1 className="text-3xl font-bold">{t(STEPS[step])}</h1>
      {step === 0 && (
        <Panel>
          <p className="mb-3">{t("onb.welcomeText")}</p>
          <p className="mb-3 text-sm text-muted">{t("onb.system")}: {os === "windows" ? "Windows" : os === "macos" ? "macOS" : "Linux"}</p>
          <Select label={t("set.language")} value={settings.lang} options={[["en", "English"], ["fr", "Français"]]} onChange={(lang) => set({ lang })} />
        </Panel>
      )}
      {step === 1 && <Sources />}
      {step === 2 && (
        <Panel>
          <Select label={t("onb.display")} value={settings.singleDisplay ?? monitors.find((m) => m.primary)?.id ?? ""}
            options={monitors.map((m, i) => [m.id, `${i + 1}. ${m.name} (${m.width} x ${m.height})`])} onChange={(singleDisplay) => set({ singleDisplay, displayMode: "single" })} />
        </Panel>
      )}
      {step >= 3 && <Preview />}
      {step === 4 && (
        <Panel>
          <div className="mb-3 flex flex-wrap gap-2">{PICKS.map((id) => <button key={id} className={`btn capitalize ${settings.look.styleId === id ? "border-accent" : ""}`} onClick={() => setLook({ styleId: id })}>{id}</button>)}</div>
          <div className="flex flex-wrap gap-2">{PALETTES.map((p) => <button key={p.id} className={`btn ${settings.look.palette.id === p.id ? "border-accent" : ""}`} onClick={() => setLook({ palette: p })}><span className="size-3" style={{ background: p.highlight }} />{p.name}</button>)}</div>
        </Panel>
      )}
      <div className="flex justify-between">
        <button className="btn" disabled={!step} onClick={() => setStep(step - 1)}>{t("act.back")}</button>
        <button className="btn-primary" onClick={() => (step === STEPS.length - 1 ? finish() : setStep(step + 1))}>{t(step === STEPS.length - 1 ? "act.finish" : "act.next")}</button>
      </div>
    </div>
  );
}
