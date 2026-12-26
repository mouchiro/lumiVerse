import { HALO_COLORS, PALETTES } from "../../core/defaults";
import { haloPalette } from "../../core/color";
import { useT } from "../../i18n";
import { useStore } from "../../state/store";
import { ColorInput, Panel, Slider, Toggle } from "./controls";

export function Halo({ className = "xl:col-span-2" }: { className?: string }) {
  const t = useT();
  const { settings, setLook } = useStore();
  const { halo, haloFollow, grain } = settings.look;
  const colors = haloPalette(settings.look);
  return (
    <Panel title={t("halo.title")} className={className}>
      <Toggle label={t("halo.enable")} checked={halo} onChange={(on) => setLook({ halo: on })} />
      {halo && (
        <>
          <Toggle label={t("back.follow")} checked={haloFollow} onChange={(on) => setLook({ haloFollow: on, haloColors: colors })} />
          {colors.map((color, i) => (
            <ColorInput key={i} label={t(`halo.c${i as 0 | 1 | 2 | 3}`)} value={color} onChange={(v) => setLook({ haloFollow: false, haloColors: colors.map((c, k) => (k === i ? v : c)) })} />
          ))}
          <div className="mt-2 flex flex-wrap gap-2">
            <button className="btn" onClick={() => setLook({ haloFollow: false, haloColors: HALO_COLORS, palette: PALETTES.find((p) => p.id === "sunset")!, grain: grain || 45 })}>{t("halo.image")}</button>
          </div>
          <p className="mt-2 text-xs text-muted">{t("halo.hint")}</p>
        </>
      )}
      <Slider label={t("halo.grain")} value={grain} min={0} max={100} onChange={(v) => setLook({ grain: v })} />
    </Panel>
  );
}
