import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";

const EASE_IN = "cubic-bezier(0.5, 0, 0.9, 0.4)";
const EASE_OUT = "cubic-bezier(0.16, 1, 0.3, 1)";
const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** The visible blocks of a page, skipping wrappers that only hold one child. */
function blocks(root: HTMLElement | null): HTMLElement[] {
  let el = root;
  while (el && el.childElementCount === 1) el = el.firstElementChild as HTMLElement;
  if (!el) return [];
  return el.childElementCount ? (Array.from(el.children) as HTMLElement[]) : [el];
}

/** Blurs the current page away upwards, then brings the next one in from below. */
export function PageTransition({ page, className, children }: { page: string; className: (page: string) => string; children: (page: string) => ReactNode }) {
  const [shown, setShown] = useState(page);
  const main = useRef<HTMLElement>(null);
  const first = useRef(true);

  useEffect(() => {
    if (page === shown) return;
    if (still()) return setShown(page);
    const out = blocks(main.current).map((el, i) =>
      el.animate(
        [{ opacity: 1, transform: "none", filter: "blur(0)" }, { opacity: 0, transform: "translateY(-44px)", filter: "blur(12px)" }],
        { duration: 190, delay: Math.min(i, 5) * 22, easing: EASE_IN, fill: "forwards" },
      ));
    let live = true;
    Promise.all(out.map((a) => a.finished)).then(() => live && setShown(page), () => {});
    return () => {
      live = false;
      out.forEach((a) => a.cancel());
    };
  }, [page, shown]);

  useLayoutEffect(() => {
    if (main.current) main.current.scrollTop = 0;
    if (first.current) {
      first.current = false;
      return;
    }
    if (still()) return;
    blocks(main.current).forEach((el, i) =>
      el.animate(
        [{ opacity: 0, transform: "translateY(52px)", filter: "blur(14px)" }, { opacity: 1, transform: "none", filter: "blur(0)" }],
        { duration: 460, delay: Math.min(i, 7) * 55, easing: EASE_OUT, fill: "backwards" },
      ));
  }, [shown]);

  return <main ref={main} className={className(shown)}>{children(shown)}</main>;
}
