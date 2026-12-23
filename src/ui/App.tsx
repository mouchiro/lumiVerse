import { getCurrentWindow } from "@tauri-apps/api/window";
import { FileUp, Home as HomeIcon, Info, Minus, Monitor, Music, Palette, Play, Settings as Cog, Square, Type, X } from "lucide-react";
import { useEffect } from "react";
import { useT } from "../i18n";
import { native, os } from "../platform";
import { runAction } from "../state/controller";
import { useStore } from "../state/store";
import { About } from "./pages/About";
import { Colors } from "./pages/Colors";
import { Displays } from "./pages/Displays";
import { Home } from "./pages/Home";
import { Import } from "./pages/Import";
import { NowPlaying } from "./pages/NowPlaying";
import { Onboarding } from "./pages/Onboarding";
import { Settings } from "./pages/Settings";
import { Sources } from "./pages/Sources";
import { Styles } from "./pages/Styles";

const NAV = [
  ["home", HomeIcon], ["now", Play], ["styles", Type], ["colors", Palette], ["displays", Monitor],
  ["sources", Music], ["import", FileUp], ["settings", Cog], ["about", Info],
] as const;

function TopBar() {
  const t = useT();
  const playback = useStore((s) => s.playback);
  const status = useStore((s) => s.lyricsStatus);
  const win = () => getCurrentWindow();
  return (
    <header data-tauri-drag-region className={`flex h-11 shrink-0 items-center gap-4 border-b border-line bg-side px-3 select-none ${os === "macos" ? "flex-row-reverse" : ""}`}>
      <strong className="flex items-center gap-2 text-sm"><img src="/logo.png" alt="" className="size-5" />LumiVerse</strong>
      <span data-tauri-drag-region className="min-w-0 flex-1 truncate text-xs text-muted">
        {playback ? `${t(playback.playing ? "status.playing" : "status.paused")}: ${playback.track.title}` : t("home.nothing")}
        {status !== "idle" && playback && `  |  ${t(`status.${status}`)}`}
      </span>
      <span className="flex items-center gap-2 text-xs">
        <span className={`size-2 rounded-xs ${playback ? "bg-good" : "bg-muted"}`} />
        {playback ? `${t("status.connected")}: ${playback.sourceName}` : t("status.disconnected")}
      </span>
      {native && (
        <span className="flex">
          <button className="btn-icon" aria-label="Minimize" onClick={() => win().minimize()}><Minus size={14} /></button>
          <button className="btn-icon" aria-label="Maximize" onClick={() => win().toggleMaximize()}><Square size={12} /></button>
          <button className="btn-icon" aria-label="Close" onClick={() => win().close()}><X size={14} /></button>
        </span>
      )}
    </header>
  );
}

export function App() {
  const t = useT();
  const { ready, settings, page, error, go } = useStore();

  useEffect(() => {
    document.documentElement.dataset.theme = settings.theme;
    document.documentElement.lang = settings.lang;
  }, [settings.theme, settings.lang]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const s = useStore.getState().settings;
      for (const action of ["toggle_fullscreen", "hide_window"] as const)
        if (s.shortcuts[action].enabled && e.key === s.shortcuts[action].keys && s.overlay.visible) { e.preventDefault(); runAction(action); }
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, []);

  if (!ready) return <div className="grid h-screen place-items-center text-muted" role="status"><span className="spinner" /></div>;

  const [name, arg] = page.split(/:(.*)/s);
  return (
    <div className="flex h-screen flex-col">
      <TopBar />
      {error && (
        <div role="alert" className="flex items-center gap-3 border-b border-line bg-raised px-4 py-2 text-sm">
          <span className="flex-1"><strong className="text-bad">{t("error.generic")}.</strong> {error}</span>
          <button className="btn" onClick={() => { useStore.setState({ error: null }); useStore.getState().load(); }}>{t("act.retry")}</button>
          <button className="btn" onClick={() => useStore.setState({ error: null })}>{t("act.dismiss")}</button>
        </div>
      )}
      {!settings.onboarded ? (
        <main className="flex-1 overflow-y-auto"><Onboarding /></main>
      ) : (
        <div className="flex min-h-0 flex-1">
          <nav className="w-52 shrink-0 space-y-0.5 border-r border-line bg-side p-2">
            {NAV.map(([id, Icon]) => (
              <button key={id} aria-current={name === id ? "page" : undefined} onClick={() => go(id)}
                className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm ${name === id ? "bg-raised text-fg" : "text-muted hover:text-fg"}`}>
                <Icon size={16} className={name === id ? "text-accent" : ""} /> {t(`nav.${id}`)}
              </button>
            ))}
          </nav>
          <main className="min-w-0 flex-1 overflow-y-auto p-5">
            {name === "home" && <Home />}
            {name === "now" && <NowPlaying />}
            {name === "styles" && <Styles />}
            {name === "colors" && <Colors />}
            {name === "displays" && <Displays />}
            {name === "sources" && <Sources />}
            {name === "import" && <Import key={arg ?? ""} id={arg} />}
            {name === "settings" && <Settings />}
            {name === "about" && <About />}
          </main>
        </div>
      )}
    </div>
  );
}
