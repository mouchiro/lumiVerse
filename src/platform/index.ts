import { invoke, isTauri } from "@tauri-apps/api/core";
import { emit, listen } from "@tauri-apps/api/event";

export type Table = "settings" | "palettes" | "presets" | "lyrics" | "favorites" | "display_profiles";
export type Row = Record<string, any>;

export interface Display { id: string; name: string; x: number; y: number; width: number; height: number; scale: number; primary: boolean }
export interface SourceStatus {
  sources: { id: string; name: string; playing: boolean; title: string }[];
  errors: Record<string, string>;
  token: string;
  clients: number;
}

export const native = isTauri();
export const os: "windows" | "macos" | "other" =
  /Windows/.test(navigator.userAgent) ? "windows" : /Mac/.test(navigator.userAgent) ? "macos" : "other";

// The browser fallback exists for interface development and tests only.
const local = {
  read: (t: Table): Row[] => JSON.parse(localStorage.getItem(`lv.${t}`) ?? "[]"),
  write: (t: Table, rows: Row[]) => localStorage.setItem(`lv.${t}`, JSON.stringify(rows)),
};
const keyOf = (t: Table) => (t === "settings" ? "key" : "id");

export async function call<T>(command: string, args?: Row): Promise<T | undefined> {
  return native ? invoke<T>(command, args) : undefined;
}

export const db = {
  async list(table: Table): Promise<Row[]> {
    return native ? invoke<Row[]>("db_list", { table }) : local.read(table);
  },
  async put(table: Table, row: Row) {
    if (native) return invoke<void>("db_put", { table, row });
    const k = keyOf(table);
    local.write(table, [...local.read(table).filter((r) => r[k] !== row[k]), row]);
  },
  async remove(table: Table, id: string | null) {
    if (native) return invoke<void>("db_delete", { table, id });
    local.write(table, id === null ? [] : local.read(table).filter((r) => r[keyOf(table)] !== id));
  },
};

export async function broadcast(event: string, payload: unknown) {
  if (native) await emit(event, payload);
}

export async function on<T>(event: string, handler: (payload: T) => void): Promise<() => void> {
  return native ? listen<T>(event, (e) => handler(e.payload)) : () => {};
}

export async function saveFile(name: string, contents: string): Promise<boolean> {
  if (native) {
    const { save } = await import("@tauri-apps/plugin-dialog");
    const path = await save({ defaultPath: name, filters: [{ name: "JSON", extensions: ["json"] }] });
    if (!path) return false;
    await invoke("write_text", { path, contents });
    return true;
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([contents], { type: "application/json" }));
  a.download = name;
  a.click();
  URL.revokeObjectURL(a.href);
  return true;
}

export async function displays(): Promise<Display[]> {
  return (await call<Display[]>("list_displays")) ?? [
    { id: "browser", name: "Browser", x: 0, y: 0, width: screen.width, height: screen.height, scale: devicePixelRatio, primary: true },
  ];
}
