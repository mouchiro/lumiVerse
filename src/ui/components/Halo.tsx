import { HALO_COLORS, PALETTES } from "../../core/defaults";
import { useT } from "../../i18n";
import { useStore } from "../../state/store";
import { ColorInput, Panel, Slider, Toggle } from "./controls";

export function Halo({ className = "xl:col-span-2" }: { className?: string }) {
  const t = useT();
  const { settings, setLook } = useStore();
  const { halo, haloColors, grain, palette } = settings.look;
  return (
    <Panel title={t("halo.title")} className={className}>
      <Toggle label={t("halo.enable")} checked={halo} onChange={(on) => setLook({ halo: on })} />
      {halo && (
        <>
          {haloColors.map((color, i) => (
            <ColorInput key={i} label={t(`halo.c${i as 0 | 1 | 2 | 3}`)} value={color} onChange={(v) => setLook({ haloColors: haloColors.map((c, k) => (k === i ? v : c)) })} />
          ))}
          <div className="mt-2 flex flex-wrap gap-2">
            <button className="btn" onClick={() => setLook({ haloColors: HALO_COLORS, palette: PALETTES.find((p) => p.id === "sunset")!, grain: grain || 45 })}>{t("halo.image")}</button>
            <button className="btn" onClick={() => setLook({ haloColors: [palette.primary, palette.highlight, palette.secondary, palette.background] })}>{t("halo.palette")}</button>
          </div>
          <p className="mt-2 text-xs text-muted">{t("halo.hint")}</p>
        </>
      )}
      <Slider label={t("halo.grain")} value={grain} min={0} max={100} onChange={(v) => setLook({ grain: v })} />
    </Panel>
  );
}
