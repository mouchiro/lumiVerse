import { create } from "zustand";
import { call, native, os } from "../platform";
import { useStore } from "./store";

interface UpdateState {
  version: string | null;
  tried: boolean;
  busy: boolean;
  /** null until the user asks. */
  checked: "current" | "failed" | null;
  check(manual?: boolean): Promise<void>;
  install(): Promise<void>;
}

export const useUpdate = create<UpdateState>((set, get) => ({
  version: null, tried: false, busy: false, checked: null,
  async check(manual = false) {
    if (!native || get().busy) return;
    try {
      const found = await call<{ version: string; tried: boolean } | null>("update_check");
      set({ version: found?.version ?? null, tried: !!found?.tried, checked: manual && !found ? "current" : null });
    } catch (e) {
      console.warn("update check failed", e);
      if (manual) set({ checked: "failed" });
    }
  },
  async install() {
    set({ busy: os === "windows" });
    try {
      await call("update_install");
    } catch (e) {
      set({ busy: false });
      useStore.getState().fail(e);
    }
  },
}));

/** Installs at launch only; a version found later waits for the user, who may be listening. */
export async function startUpdates() {
  if (!native) return;
  await useUpdate.getState().check();
  const { version, tried } = useUpdate.getState();
  if (version && !tried && os === "windows" && useStore.getState().settings.autoUpdate) await useUpdate.getState().install();
  setInterval(() => void useUpdate.getState().check(), 6 * 3600 * 1000);
}
