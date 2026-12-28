import { useState } from "react";
import { useT } from "../../i18n";
import { Tabs } from "../components/controls";
import { Preview } from "../components/Preview";
import { Colors } from "./Colors";
import { Styles } from "./Styles";
import { TextSettings } from "./Text";

export function Appearance() {
  const t = useT();
  const [tab, setTab] = useState<"styles" | "colors" | "text">("styles");
  return (
    <div className="grid items-start gap-4 xl:grid-cols-[1fr_28rem]">
      <div className="min-w-0 space-y-4">
        <Tabs value={tab} onChange={setTab} options={[["styles", t("look.styles")], ["colors", t("look.colors")], ["text", t("look.text")]]} />
        {tab === "styles" && <Styles />}
        {tab === "colors" && <Colors />}
        {tab === "text" && <TextSettings />}
      </div>
      <div className="order-first xl:sticky xl:top-0 xl:order-none"><Preview /></div>
    </div>
  );
}
