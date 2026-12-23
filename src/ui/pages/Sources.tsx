import { Copy, RefreshCw } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useT } from "../../i18n";
import { call, os, type SourceStatus } from "../../platform";
import { useStore } from "../../state/store";
import { Empty, Panel, Select, Toggle } from "../components/controls";

export function Sources() {
  const t = useT();
  const { settings, set, fail } = useStore();
  const [status, setStatus] = useState<SourceStatus>({ sources: [], errors: {}, token: "", clients: 0 });
  const [copied, setCopied] = useState(false);
  const refresh = useCallback(() => call<SourceStatus>("source_status").then((s) => s && setStatus(s)).catch(fail), [fail]);
  useEffect(() => {
    refresh();
    const id = setInterval(refresh, 1500);
    return () => clearInterval(id);
  }, [refresh]);

  const enabled = (prefix: string) => !settings.disabledSources.includes(prefix);
  const toggle = (prefix: string, on: boolean) =>
    set({ disabledSources: on ? settings.disabledSources.filter((x) => x !== prefix) : [...settings.disabledSources, prefix] });
  const nativePrefix = os === "macos" ? "mac:" : "windows:";

  return (
    <div className="grid items-start gap-4 xl:grid-cols-2">
      <Panel title={t(os === "macos" ? "sources.mac" : "sources.system")}>
        {os === "other" ? <Empty>{t("sources.unsupported")}</Empty> : (
          <>
            <p className="text-sm text-muted">{t(os === "macos" ? "sources.macHint" : "sources.systemHint")}</p>
            <Toggle label={t("sources.enabled")} checked={enabled(nativePrefix)} onChange={(v) => toggle(nativePrefix, v)} />
            {Object.entries(status.errors).filter(([k]) => k !== "browser").map(([k, v]) => <p key={k} role="alert" className="text-sm text-bad">{k}: {v}</p>)}
          </>
        )}
      </Panel>
      <Panel title={t("sources.browser")}>
        <p className="mb-3 text-sm text-muted">{t("sources.browserHint")}</p>
        <Toggle label={t("sources.enabled")} checked={enabled("browser:")} onChange={(v) => toggle("browser:", v)} />
        <div className="flex flex-wrap items-center gap-2">
          <input readOnly className="input flex-1 font-mono" aria-label={t("sources.code")} value={status.token} />
          <button className="btn" onClick={() => navigator.clipboard.writeText(status.token).then(() => setCopied(true)).catch(fail)}><Copy size={14} /> {t(copied ? "act.copied" : "act.copy")}</button>
          <button className="btn" onClick={() => call("new_bridge_token").then(refresh).catch(fail)}><RefreshCw size={14} /> {t("act.regenerate")}</button>
        </div>
        <p className="mt-3 text-sm">{t("sources.clients")}: {status.clients}</p>
        {status.errors.browser && <p role="alert" className="text-sm text-bad">{status.errors.browser}</p>}
      </Panel>
      <Panel title={t("sources.detected")} className="xl:col-span-2">
        {status.sources.length ? (
          <>
            <ul className="mb-3 space-y-1 text-sm">{status.sources.map((s) => <li key={s.id}><strong>{s.name}</strong> <span className="text-muted">{s.title}  |  {t(s.playing ? "status.playing" : "status.paused")}</span></li>)}</ul>
            <Select label={t("sources.preferred")} value={settings.preferredSource ?? ""} options={[["", t("sources.auto")], ...status.sources.map((s) => [s.id, `${s.name}: ${s.title}`] as [string, string])]} onChange={(v) => set({ preferredSource: v || null })} />
          </>
        ) : <Empty>{t("sources.none")}</Empty>}
      </Panel>
    </div>
  );
}
