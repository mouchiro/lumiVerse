import { useT } from "../../i18n";
import { os } from "../../platform";
import { useUpdate } from "../../state/update";

export function UpdateBanner() {
  const t = useT();
  const { version, busy, install } = useUpdate();
  if (!version) return null;
  return (
    <div role="status" className="flex items-center gap-3 border-b border-line bg-raised px-4 py-2 text-sm">
      <span className="flex-1">{t(busy ? "update.installing" : "update.available")} <strong>{version}</strong></span>
      {!busy && <button className="btn" onClick={() => void install()}>{t(os === "windows" ? "update.install" : "update.download")}</button>}
    </div>
  );
}
