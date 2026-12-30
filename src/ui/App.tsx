import { getCurrentWindow } from "@tauri-apps/api/window";
import { FileText, Lightbulb, Minus, Monitor, Palette, Play, Settings as Cog, Square, X } from "lucide-react";
import { useEffect } from "react";
import { PageTransition } from "./components/PageTransition";
import { useT } from "../i18n";
import { native, os } from "../platform";
import { runAction } from "../state/controller";
import { useStore } from "../state/store";
import { UpdateBanner } from "./components/UpdateBanner";
import { Appearance } from "./pages/Appearance";
import { Displays } from "./pages/Displays";
import { Lights } from "./pages/Lights";
import { Import } from "./pages/Import";
import { Player } from "./pages/Player";
import { Onboarding } from "./pages/Onboarding";
import { Settings } from "./pages/Settings";

const NAV = [["now", Play], ["look", Palette], ["displays", Monitor], ["lights", Lightbulb], ["import", FileText], ["settings", Cog]] as const;

function TopBar() {
  const t = useT();
  const playback = useStore((s) => s.playback);
  const status = useStore((s) => s.lyricsStatus);
  const win = () => getCurrentWindow();
  return (
    <header data-tauri-drag-region className={`flex h-12 shrink-0 items-center gap-3 bg-side pr-2 pl-3 select-none ${os === "macos" ? "flex-row-reverse" : ""}`}>
      <img src="/logo.png" alt="LumiVerse" className="mr-3 size-8" />
      <span data-tauri-drag-region className="min-w-0 flex-1 truncate text-center text-xs text-muted">
        {playback ? `${t(playback.playing ? "status.playing" : "status.paused")}: ${playback.track.title}` : t("home.nothing")}
        {status !== "idle" && playback && `  |  ${t(`status.${status}`)}`}
      </span>
      <span className="flex items-center gap-2 text-xs text-muted">
        <span className={`size-2 rounded-xs ${playback ? "bg-accent" : "bg-muted"}`} />
        {playback ? `${t("status.connected")}: ${playback.sourceName}` : t("status.disconnected")}
      </span>
      {native && (
        <span className="flex">
          <button className="btn-icon" aria-label="Minimize" onClick={() => win().minimize()}><Minus size={15} /></button>
          <button className="btn-icon" aria-label="Maximize" onClick={() => win().toggleMaximize()}><Square size={12} /></button>
          <button className="btn-icon" aria-label="Close" onClick={() => win().close()}><X size={15} /></button>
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

  const [first] = page.split(":");
  const name = NAV.some(([id]) => id === first) ? first : "now";
  const active = NAV.findIndex(([id]) => id === name);
  return (
    <div className="flex h-screen flex-col">
      <TopBar />
      <UpdateBanner />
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
        <div className="flex min-h-0 flex-1 bg-side">
          <nav className="w-24 shrink-0 overflow-y-auto py-2">
            <div className="relative mx-auto flex w-20 flex-col gap-1.5">
              {active >= 0 && <span aria-hidden className="nav-marker" style={{ transform: `translateY(${active * 62}px)` }} />}
              {NAV.map(([id, Icon]) => (
                <button key={id} aria-current={name === id ? "page" : undefined} onClick={() => go(id)}
                  className="nav-item">
                  <Icon size={21} />
                  <span className="text-[11px] leading-none">{t(`nav.${id}`)}</span>
                </button>
              ))}
            </div>
          </nav>
          <PageTransition page={page} className={(shown) => `mr-2 mb-2 min-w-0 flex-1 overflow-x-hidden overflow-y-auto rounded-2xl border border-line bg-bg ${shown === "now" || shown === "home" ? "" : "p-6"}`}>
            {(shown) => {
              const [first, arg] = shown.split(/:(.*)/s);
              const view = NAV.some(([id]) => id === first) ? first : "now";
              return (
                <>
                  {view === "now" && <Player />}
                  {view === "look" && <Appearance />}
                  {view === "displays" && <Displays />}
                  {view === "lights" && <Lights />}
                  {view === "import" && <Import key={arg ?? ""} id={arg} />}
                  {view === "settings" && <Settings />}
                </>
              );
            }}
          </PageTransition>
        </div>
      )}
    </div>
  );
}
