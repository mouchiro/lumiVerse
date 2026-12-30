import { useT } from "../../i18n";
import { Panel } from "../components/controls";

export function About() {
  const t = useT();
  return (
    <Panel className="max-w-2xl">
      <h2 className="mb-2 text-sm font-semibold">LumiVerse</h2>
      <p className="mb-3 text-sm">{t("about.text")}</p>
      {([1, 2, 3, 4] as const).map((n) => <p key={n} className="mb-2 text-sm text-muted">{t(`set.privacy${n}`)}</p>)}
      <p className="mb-1 text-sm text-muted">{t("about.version")} 1.14.0</p>
      <p className="text-sm text-muted">{t("about.updates")}</p>
    </Panel>
  );
}
