import { useEffect, useState } from "react";

export const BUILTIN_FONTS: [string, string][] = [
  ["Inter, 'Segoe UI', 'Helvetica Neue', Arial", "Sans"],
  ["'Arial Black', 'Segoe UI Black', Impact", "Black"],
  ["Georgia, 'Times New Roman', serif", "Serif"],
  ["Impact, 'Arial Narrow', 'Helvetica Neue'", "Condensed"],
  ["'Trebuchet MS', 'Avenir Next', Verdana", "Rounded"],
  ["'Cascadia Mono', 'SF Mono', Consolas, monospace", "Mono"],
  ["'Segoe Script', 'Snell Roundhand', cursive", "Script"],
];

// IndexedDB is shared by every window, so overlays see imported fonts too.
function store<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open("lumiverse", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("fonts");
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const req = run(open.result.transaction("fonts", mode).objectStore("fonts"));
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    };
  });
}

const loaded = new Set<string>();
const listeners = new Set<() => void>();

async function register(name: string, data: ArrayBuffer) {
  if (loaded.has(name)) return;
  const face = await new FontFace(name, data).load();
  document.fonts.add(face);
  loaded.add(name);
  listeners.forEach((l) => l());
}

export async function loadFonts() {
  const names = (await store("readonly", (s) => s.getAllKeys())) as string[];
  for (const name of names) await register(name, await store<ArrayBuffer>("readonly", (s) => s.get(name)));
}

export async function importFont(file: File) {
  const name = file.name.replace(/\.[^.]+$/, "").replace(/['"\\]/g, "");
  const data = await file.arrayBuffer();
  await register(name, data);
  await store("readwrite", (s) => s.put(data, name));
  return name;
}

export function useFonts() {
  const [names, setNames] = useState([...loaded]);
  useEffect(() => {
    const update = () => setNames([...loaded]);
    listeners.add(update);
    update();
    return () => void listeners.delete(update);
  }, []);
  return names;
}
