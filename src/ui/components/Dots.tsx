import { useEffect, useRef } from "react";
import { useStore } from "../../state/store";

const GAP = 11;

/** A ring of halftone dots that slowly ripples, faster while music plays. It does not listen to audio. */
export function Dots({ className = "" }: { className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const playing = useStore((s) => !!s.playback?.playing);
  const still = useStore((s) => s.settings.performance.energySaver);
  const theme = useStore((s) => s.settings.theme);
  const speed = useRef(1);
  speed.current = playing ? 2.4 : 1;

  useEffect(() => {
    const canvas = ref.current!;
    const ctx = canvas.getContext("2d")!;
    const color = getComputedStyle(document.documentElement).getPropertyValue("--accent").trim();
    const frozen = still || matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0, last = 0, phase = 0;
    const draw = () => {
      const dpr = Math.min(devicePixelRatio || 1, 2);
      const w = canvas.clientWidth, h = canvas.clientHeight;
      if (canvas.width !== Math.round(w * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = color;
      for (let y = GAP / 2; y < h; y += GAP) {
        for (let x = GAP / 2; x < w; x += GAP) {
          const dx = (x - w / 2) / (w * 0.4), dy = (y - h / 2) / (h * 0.36);
          const angle = Math.atan2(dy, dx);
          const radius = 0.72 + 0.12 * Math.sin(angle * 3 + phase) + 0.07 * Math.sin(angle * 5 - phase * 1.7);
          const near = Math.exp(-(((Math.hypot(dx, dy) - radius) / 0.24) ** 2));
          const r = near * GAP * 0.36;
          if (r < 0.35) continue;
          ctx.globalAlpha = 0.25 + 0.75 * near;
          ctx.beginPath();
          ctx.arc(x, y, r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    };
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      if (now - last < 33 || document.hidden) return;
      phase += (Math.min(100, now - last) / 1000) * 0.6 * speed.current;
      last = now;
      draw();
    };
    const observer = new ResizeObserver(draw);
    observer.observe(canvas);
    if (!frozen) raf = requestAnimationFrame(frame);
    return () => { cancelAnimationFrame(raf); observer.disconnect(); };
  }, [still, theme]);

  return <canvas ref={ref} aria-hidden className={`pointer-events-none block ${className}`} />;
}
