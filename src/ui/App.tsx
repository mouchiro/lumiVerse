import { getCurrentWindow } from "@tauri-apps/api/window";
import { ChevronLeft, ChevronRight, FileUp, Home as HomeIcon, Info, Lightbulb, Minus, Monitor, Music, Palette, Play, Settings as Cog, Square, Type, X } from "lucide-react";
import { useEffect } from "react";
import { PageTransition } from "./components/PageTransition";
import { useT } from "../i18n";
import { native, os } from "../platform";
import { runAction } from "../state/controller";
import { useStore } from "../state/store";
import { About } from "./pages/About";
import { Colors } from "./pages/Colors";
import { Displays } from "./pages/Displays";
import { Home } from "./pages/Home";
import { Lights } from "./pages/Lights";
import { Import } from "./pages/Import";
import { Player } from "./pages/Player";
import { Onboarding } from "./pages/Onboarding";
import { Settings } from "./pages/Settings";
import { Sources } from "./pages/Sources";
import { Styles } from "./pages/Styles";

const NAV = [
  ["home", HomeIcon], ["now", Play], ["styles", Type], ["colors", Palette], ["displays", Monitor], ["lights", Lightbulb],
  ["sources", Music], ["import", FileUp], ["settings", Cog], ["about", Info],
] as const;

function TopBar() {
  const t = useT();
  const playback = useStore((s) => s.playback);
  const status = useStore((s) => s.lyricsStatus);
  const win = () => getCurrentWindow();
  return (
    <header data-tauri-drag-region className={`flex h-12 shrink-0 items-center gap-3 bg-side pr-2 pl-3 select-none ${os === "macos" ? "flex-row-reverse" : ""}`}>
      <img src="/logo.png" alt="LumiVerse" className="mr-3 size-8" />
      <button className="btn-icon text-muted" aria-label="Back" onClick={() => history.back()}><ChevronLeft size={18} /></button>
      <button className="btn-icon text-muted" aria-label="Forward" onClick={() => history.forward()}><ChevronRight size={18} /></button>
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

/** Keeps the back and forward arrows in step with the visited pages. */
function useHistory() {
  const page = useStore((s) => s.page);
  useEffect(() => {
    if (history.state?.page !== page) history[history.state ? "pushState" : "replaceState"]({ page }, "");
  }, [page]);
  useEffect(() => {
    const onPop = (e: PopStateEvent) => e.state?.page && useStore.getState().go(e.state.page);
    addEventListener("popstate", onPop);
    return () => removeEventListener("popstate", onPop);
  }, []);
}

export function App() {
  const t = useT();
  const { ready, settings, page, error, go } = useStore();
  useHistory();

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

  const name = page.split(":")[0];
  const active = NAV.findIndex(([id]) => id === name);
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
        <div className="flex min-h-0 flex-1 bg-side">
          <nav className="w-16 shrink-0 overflow-y-auto py-2">
            <div className="relative mx-auto flex w-11 flex-col gap-1.5">
              {active >= 0 && <span aria-hidden className="nav-marker" style={{ transform: `translateY(${active * 50}px)` }} />}
              {NAV.map(([id, Icon]) => (
                <button key={id} aria-current={name === id ? "page" : undefined} aria-label={t(`nav.${id}`)} title={t(`nav.${id}`)} onClick={() => go(id)}
                  className="nav-item">
                  <Icon size={21} />
                </button>
              ))}
            </div>
          </nav>
          <PageTransition page={page} className={(shown) => `mr-2 mb-2 min-w-0 flex-1 overflow-x-hidden overflow-y-auto rounded-2xl border border-line bg-bg ${shown === "now" ? "" : "p-6"}`}>
            {(shown) => {
              const [view, arg] = shown.split(/:(.*)/s);
              return (
                <>
                  {view === "home" && <Home />}
                  {view === "now" && <Player />}
                  {view === "styles" && <Styles />}
                  {view === "colors" && <Colors />}
                  {view === "displays" && <Displays />}
                  {view === "sources" && <Sources />}
                  {view === "lights" && <Lights />}
                  {view === "import" && <Import key={arg ?? ""} id={arg} />}
                  {view === "settings" && <Settings />}
                  {view === "about" && <About />}
                </>
              );
            }}
          </PageTransition>
        </div>
      )}
    </div>
  );
}
