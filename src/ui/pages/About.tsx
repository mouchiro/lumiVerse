import { useT } from "../../i18n";
import { Panel } from "../components/controls";

export function About() {
  const t = useT();
  return (
    <Panel className="max-w-2xl">
      <h1 className="mb-2 text-2xl font-bold">LumiVerse</h1>
      <p className="mb-3 text-sm">{t("about.text")}</p>
      <p className="mb-1 text-sm text-muted">{t("about.version")} 1.11.0</p>
      <p className="text-sm text-muted">{t("about.updates")}</p>
    </Panel>
  );
}
