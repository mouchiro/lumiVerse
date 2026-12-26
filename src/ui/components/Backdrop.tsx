import { backdropColor } from "../../core/color";
import { useT } from "../../i18n";
import { hideWallpaper } from "../../state/controller";
import { useStore } from "../../state/store";
import { ColorInput, Panel, Toggle } from "./controls";

export function Backdrop() {
  const t = useT();
  const { settings, setLook } = useStore();
  const { backdrop, palette, halo } = settings.look;
  return (
    <Panel title={t("back.title")} className="xl:col-span-2">
      <Toggle label={t("back.enable")} checked={!halo && backdrop !== null} disabled={halo} onChange={(on) => setLook({ backdrop: on ? palette.background : null })} />
      {halo && <p className="text-xs text-muted">{t("back.haloOn")}</p>}
      {!halo && backdrop !== null && (
        <>
          <Toggle label={t("back.follow")} checked={settings.look.backdropFollow} onChange={(backdropFollow) => setLook({ backdropFollow, backdrop: backdropColor(settings.look) })} />
          <ColorInput label={t("back.color")} value={backdropColor(settings.look)!} onChange={(v) => setLook({ backdrop: v, backdropFollow: false })} />
        </>
      )}
      <button className="btn-primary mt-2" onClick={hideWallpaper}>{t("back.hide")}</button>
      <p className="mt-2 text-xs text-muted">{t("back.hint")}</p>
    </Panel>
  );
}
