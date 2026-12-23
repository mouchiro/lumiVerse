import { useEffect, useRef } from "react";
import { LyricRenderer, type Scene } from "../../engine/renderer";
import { t } from "../../i18n";
import { useStore } from "../../state/store";

interface Props {
  /** Called every frame, so React never rerenders for animation. */
  scene: () => Scene;
  gpu?: boolean;
  fps?: number;
  quality?: number;
  transition?: "fade" | "zoom" | "slide";
  still?: boolean;
  className?: string;
}

export function LyricCanvas({ scene, gpu = true, fps = 60, quality = 1, transition = "fade", still = false, className = "" }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const source = useRef(scene);
  source.current = scene;

  useEffect(() => {
    const canvas = ref.current!;
    let renderer: LyricRenderer;
    try {
      renderer = new LyricRenderer(canvas, { gpu, quality, transition });
    } catch (e) {
      useStore.getState().fail(`${t("error.render")}: ${e}`);
      return;
    }
    let raf = 0, last = 0, failed = false;
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      if (now - last < 1000 / fps - 2) return;
      last = now;
      try {
        renderer.render(source.current(), now / 1000);
      } catch (e) {
        if (!failed) useStore.getState().fail(`${t("error.render")}: ${e}`);
        failed = true;
      }
    };
    const draw = () => renderer.render(source.current(), 100);
    const observer = still ? new ResizeObserver(draw) : null;
    if (observer) observer.observe(canvas);
    else raf = requestAnimationFrame(frame);
    return () => { cancelAnimationFrame(raf); observer?.disconnect(); renderer.dispose(); };
  }, [gpu, fps, quality, transition, still]);

  // A canvas keeps its first context type, so changing renderer needs a new element.
  return <canvas key={gpu ? "gl" : "2d"} ref={ref} className={`block h-full w-full ${className}`} />;
}
