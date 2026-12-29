import { RefreshCw } from "lucide-react";
import { EFFECTS, roomAmbience, type LightSettings } from "../../core/lights";
import { styleById } from "../../engine/styles";
import { useT } from "../../i18n";
import { native } from "../../platform";
import { useLights, type Device } from "../../state/lights";
import { useStore } from "../../state/store";
import { ColorInput, Empty, Panel, Select, Slider, Toggle } from "../components/controls";

function Leds({ colors }: { colors: number[][] }) {
  return (
    <div aria-hidden className="my-3 flex h-3 gap-1">
      {Array.from({ length: 24 }, (_, i) => <span key={i} className="flex-1 rounded-[2px] bg-raised" style={colors[i] && { background: `rgb(${colors[i].join(",")})` }} />)}
    </div>
  );
}

function Swatches({ colors }: { colors: string[] }) {
  return <div className="my-2 flex gap-1">{colors.map((c, i) => <span key={i} className="size-6 rounded-sm border border-line" style={{ background: c }} />)}</div>;
}

function Devices({ list }: { list: Device[] }) {
  const t = useT();
  const { settings, set } = useStore();
  const { off } = settings.lights;
  const include = (id: string, on: boolean) => set({ lights: { ...settings.lights, off: on ? off.filter((x) => x !== id) : [...off, id] } });
  return (
    <ul className="mt-2 divide-y divide-line border-t border-line">
      {list.map((d) => (
        <li key={d.id}>
          <label className="flex items-center gap-3 py-2 text-sm">
            <input type="checkbox" className="check" checked={!off.includes(d.id)} onChange={(e) => include(d.id, e.target.checked)} />
            <span className="min-w-0 flex-1 truncate">{d.name}</span>
            <span className="text-xs text-muted">{t(`lights.cat.${d.category}` as Parameters<typeof t>[0])}{d.leds > 1 && `, ${d.leds} LED`}</span>
          </label>
        </li>
      ))}
    </ul>
  );
}

export function Lights() {
  const t = useT();
  const { settings, set } = useStore();
  const { scan, scanning, preview, search } = useLights();
  const lights = settings.lights;
  const change = (patch: Partial<LightSettings>) => set({ lights: { ...lights, ...patch } });
  const style = styleById(settings.look.styleId);
  const room = roomAmbience(settings.look, style.category, lights.motion);
  const found = (group: Device["group"]) => scan?.devices.filter((d) => d.group === group) ?? [];

  return (
    <div className="grid gap-4 xl:grid-cols-2">
      <div className="flex flex-wrap items-center gap-3 xl:col-span-2">
        <h1 className="display mr-auto text-2xl">{t("nav.lights")}</h1>
        <button className="btn-primary" disabled={!native || scanning} onClick={search}>
          <RefreshCw size={15} className={scanning ? "spinner" : ""} />{t(scanning ? "lights.searching" : "lights.search")}
        </button>
      </div>
      {!native && <p className="text-sm text-muted xl:col-span-2">{t("lights.appOnly")}</p>}
      {native && scanning && <p className="text-sm text-muted xl:col-span-2">{t("lights.firstRun")}</p>}
      {scan?.errors.map((e) => <p key={e} className="text-sm text-bad xl:col-span-2">{e}</p>)}

      <Panel className="xl:col-span-2">
        <Toggle label={t("lights.pauseOthers")} checked={lights.pauseOthers} disabled={!native} onChange={(pauseOthers) => change({ pauseOthers })} />
        <p className="text-xs text-muted">{t("lights.pauseHint")}</p>
      </Panel>

      <Panel title={t("lights.pc")}>
        <Toggle label={t("lights.animate")} checked={lights.pcOn} disabled={!native} onChange={(pcOn) => change({ pcOn })} />
        <Leds colors={preview.pc} />
        <Select label={t("lights.effect")} value={lights.motion} options={EFFECTS.map((e) => [e, t(`lights.fx.${e}`)])} onChange={(motion) => change({ motion })} />
        <Toggle label={t("lights.followPalette")} checked={lights.pcFollow} onChange={(pcFollow) => change({ pcFollow })} />
        {lights.pcFollow ? <Swatches colors={room.colors} /> : lights.colors.map((color, i) => (
          <ColorInput key={i} label={`${t("lights.color")} ${i + 1}`} value={color} onChange={(v) => change({ colors: lights.colors.map((c, k) => (k === i ? v : c)) })} />
        ))}
        {found("pc").length > 0 ? <Devices list={found("pc")} /> : scan && <Empty>{t(scan.openrgb ? "lights.noPc" : "lights.noOpenrgb")}</Empty>}
        <p className="mt-2 text-xs text-muted">{t("lights.pcHint")}</p>
      </Panel>

      <Panel title={t("lights.room")}>
        <Toggle label={t("lights.ambience")} checked={lights.roomOn} disabled={!native} onChange={(roomOn) => change({ roomOn })} />
        <Leds colors={preview.room} />
        <p className="text-sm">{t("lights.follows")} <strong>{style.name}</strong>, {t(`lights.fx.${room.effect}`).toLowerCase()}</p>
        <Swatches colors={room.colors} />
        {found("room").length > 0 ? <Devices list={found("room")} /> : scan && <Empty>{t("lights.noRoom")}</Empty>}
        <p className="mt-2 text-xs text-muted">{t("lights.roomHint")}</p>
      </Panel>

      <Panel title={t("lights.common")} className="xl:col-span-2">
        <Slider label={t("lights.brightness")} value={lights.brightness} min={5} max={100} onChange={(brightness) => change({ brightness })} />
        <Slider label={t("lights.speed")} value={lights.speed} min={1} max={100} onChange={(speed) => change({ speed })} />
      </Panel>
    </div>
  );
}
