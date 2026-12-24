import { useT } from "../../i18n";
import { hideWallpaper } from "../../state/controller";
import { useStore } from "../../state/store";
import { ColorInput, Panel, Toggle } from "./controls";

export function Backdrop() {
  const t = useT();
  const { settings, setLook } = useStore();
  const { backdrop, palette } = settings.look;
  return (
    <Panel title={t("back.title")} className="xl:col-span-2">
      <Toggle label={t("back.enable")} checked={backdrop !== null} onChange={(on) => setLook({ backdrop: on ? palette.background : null })} />
      {backdrop !== null && <ColorInput label={t("back.color")} value={backdrop} onChange={(v) => setLook({ backdrop: v })} />}
      <button className="btn-primary mt-2" onClick={hideWallpaper}>{t("back.hide")}</button>
      <p className="mt-2 text-xs text-muted">{t("back.hint")}</p>
    </Panel>
  );
}
