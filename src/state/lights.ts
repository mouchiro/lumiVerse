import { create } from "zustand";
import { lightsConfig } from "../core/lights";
import { styleById } from "../engine/styles";
import { call, native, on } from "../platform";
import { useStore } from "./store";

export interface Device { id: string; name: string; kind: "openrgb" | "razer" | "wled" | "govee" | "lifx"; category: string; leds: number; group: "pc" | "room" }
interface Scan { devices: Device[]; openrgb: boolean; errors: string[] }

interface LightsState {
  scan: Scan | null;
  scanning: boolean;
  preview: { pc: number[][]; room: number[][] };
  search(): Promise<void>;
}

export const useLights = create<LightsState>((set) => ({
  scan: null, scanning: false, preview: { pc: [], room: [] },
  async search() {
    set({ scanning: true });
    try {
      set({ scan: (await call<Scan>("lights_scan")) ?? null });
    } catch (e) {
      useStore.getState().fail(e);
    } finally {
      set({ scanning: false });
    }
  },
}));

export async function startLights() {
  let sent = "";
  let paused = false;
  const pauseOthers = async (wanted: boolean) => {
    if (!native || wanted === paused) return;
    paused = wanted;
    try {
      await call("rgb_pause", { on: wanted });
      // The helper needs a moment to stop everything before devices are listed again.
      if (wanted) setTimeout(() => void useLights.getState().search(), 6000);
    } catch (e) {
      const { settings, set, fail } = useStore.getState();
      set({ lights: { ...settings.lights, pauseOthers: false } });
      fail(e);
    }
  };
  const push = () => {
    const { settings, ready } = useStore.getState();
    if (ready) void pauseOthers(settings.lights.pauseOthers);
    const config = lightsConfig(settings.lights, settings.look, styleById(settings.look.styleId).category);
    const next = JSON.stringify(config);
    if (next === sent) return;
    sent = next;
    call("lights_apply", { config }).catch(useStore.getState().fail);
  };
  useStore.subscribe(push);
  await on<LightsState["preview"]>("lights", (preview) => useLights.setState({ preview }));
  // Not awaited: the first run downloads OpenRGB and must not hold up the app.
  if (!native) return;
  void useLights.getState().search();
  // The microphone is noticed as soon as it is plugged in.
  setInterval(async () => {
    const { scan, scanning } = useLights.getState();
    if (!scan || scanning) return;
    const mic = await call<Device | null>("lights_mic").catch(() => null);
    const current = useLights.getState().scan;
    if (!current || !!mic === current.devices.some((d) => d.kind === "razer")) return;
    const others = current.devices.filter((d) => d.kind !== "razer");
    useLights.setState({ scan: { ...current, devices: mic ? [...others, mic] : others } });
  }, 3000);
}
