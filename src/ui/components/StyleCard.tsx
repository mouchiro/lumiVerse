import { Star } from "lucide-react";
import { memo, useState } from "react";
import { sample } from "../../core/sample";
import { useT } from "../../i18n";
import { useStore } from "../../state/store";
import { styleById } from "../../engine/styles";
import { LyricCanvas } from "./LyricCanvas";

const demo = sample("short", true);

export const StyleCard = memo(function StyleCard({ id }: { id: string }) {
  const t = useT();
  const [hover, setHover] = useState(false);
  const style = styleById(id);
  const palette = useStore((s) => s.settings.look.palette);
  const active = useStore((s) => s.settings.look.styleId === id);
  const favorite = useStore((s) => s.favorites.includes(id));
  const scene = () => {
    const look = useStore.getState().settings.look;
    const line = demo.lines[2];
    return {
      look: { ...look, styleId: id, backgroundOpacity: 1 },
      lyrics: demo,
      time: hover ? (performance.now() / 1000) % demo.duration : line.end - 0.05,
    };
  };
  return (
    <div className={`relative overflow-hidden rounded-xl border ${active ? "border-accent" : "border-line"}`} onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}>
      <button className="block w-full text-left" aria-pressed={active} onClick={() => useStore.getState().setLook({ styleId: id })} onFocus={() => setHover(true)} onBlur={() => setHover(false)}>
        <div className="aspect-video" style={{ background: palette.background }}>
          {/* 2D only: browsers cap the number of live WebGL contexts. */}
          <LyricCanvas key={`${hover}-${palette.id}-${palette.highlight}`} scene={scene} gpu={false} still={!hover} fps={30} />
        </div>
        <span className="block px-3 py-2 text-sm font-medium">
          {style.name}
          <span className="block text-xs font-normal text-muted">{t(`cat.${style.category}`)}</span>
        </span>
      </button>
      <button className="btn-icon absolute right-2 bottom-2" aria-label={`${t("act.favorite")} ${style.name}`} aria-pressed={favorite} onClick={() => useStore.getState().toggleFavorite(id)}>
        <Star size={15} className={favorite ? "fill-accent text-accent" : ""} />
      </button>
    </div>
  );
});
