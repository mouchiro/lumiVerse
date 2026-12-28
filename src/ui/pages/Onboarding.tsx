import { useT } from "../../i18n";
import { useStore } from "../../state/store";
import { Panel, Select } from "../components/controls";

export function Onboarding() {
  const t = useT();
  const { settings, set, go } = useStore();
  return (
    <div className="mx-auto max-w-xl space-y-5 p-8">
      <h1 className="display text-3xl">{t("onb.welcome")}</h1>
      <p>{t("onb.welcomeText")}</p>
      <Panel>
        <Select label={t("set.language")} value={settings.lang} options={[["en", "English"], ["fr", "Français"]]} onChange={(lang) => set({ lang })} />
      </Panel>
      <button className="btn-primary" onClick={() => { set({ onboarded: true }); go("now"); }}>{t("onb.go")}</button>
    </div>
  );
}
