import { useT } from "../../i18n";
import { native } from "../../platform";
import { useUpdate } from "../../state/update";
import { Panel } from "../components/controls";

export function About() {
  const t = useT();
  const { checked, check } = useUpdate();
  return (
    <Panel className="max-w-2xl">
      <h2 className="mb-2 text-sm font-semibold">LumiVerse</h2>
      <p className="mb-3 text-sm">{t("about.text")}</p>
      {([1, 2, 3, 4] as const).map((n) => <p key={n} className="mb-2 text-sm text-muted">{t(`set.privacy${n}`)}</p>)}
      <p className="mb-1 text-sm text-muted">{t("about.version")} 1.15.0</p>
      <p className="mb-3 text-sm text-muted">{t("about.updates")}</p>
      <button className="btn" disabled={!native} onClick={() => void check(true)}>{t("update.check")}</button>
      {checked && <p className="mt-2 text-sm">{t(`update.${checked}`)}</p>}
    </Panel>
  );
}
