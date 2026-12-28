import { Play, Square } from "lucide-react";
import { useT } from "../../i18n";
import { runAction } from "../../state/controller";
import { useStore } from "../../state/store";

export function OverlayButton() {
  const t = useT();
  const visible = useStore((s) => s.settings.overlay.visible);
  return (
    <button className="btn-primary" onClick={() => runAction("toggle_lyrics")}>
      {visible ? <Square size={15} /> : <Play size={15} />} {t(visible ? "act.stop" : "act.start")}
    </button>
  );
}
