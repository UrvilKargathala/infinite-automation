"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

const EDGE = "absolute inset-y-0 z-10 pointer-events-none from-white to-transparent";
const ARROW =
  "pointer-events-auto sticky top-1/2 w-9 h-9 rounded-full bg-white border border-border shadow-dropdown flex items-center justify-center text-text-secondary hover:text-brand-blue transition-colors";

/** Horizontal scroller that shows when there is more to see: a soft fade on that edge, plus arrow buttons with `arrows` (boards). */
export function ScrollArea({ children, className = "", arrows = false }: {
  children: React.ReactNode;
  className?: string;
  arrows?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState({ left: false, right: false });

  const measure = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const left = el.scrollLeft > 4;
    const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 4;
    setMore((m) => (m.left === left && m.right === right ? m : { left, right }));
  }, []);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    Array.from(el.children).forEach((c) => ro.observe(c));
    return () => ro.disconnect();
  }, [measure]);

  // Children can be added or removed (a new stage, a filter) without this element resizing.
  useEffect(measure);

  function page(dir: 1 | -1) {
    const el = ref.current;
    if (!el) return;
    const smooth = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollBy({ left: dir * el.clientWidth * 0.8, behavior: smooth ? "smooth" : "auto" });
  }

  return (
    <div className="relative">
      <div ref={ref} onScroll={measure} className={`overflow-x-auto scroll-hover ${className}`}>{children}</div>
      {more.left && (
        <div className={`${EDGE} left-0 bg-gradient-to-r ${arrows ? "w-16" : "w-8"}`}>
          {arrows && <button type="button" onClick={() => page(-1)} aria-label="Scroll left" className={ARROW}><ChevronLeft size={18} /></button>}
        </div>
      )}
      {more.right && (
        <div className={`${EDGE} right-0 bg-gradient-to-l flex justify-end items-start ${arrows ? "w-16" : "w-8"}`}>
          {arrows && <button type="button" onClick={() => page(1)} aria-label="Scroll right" className={ARROW}><ChevronRight size={18} /></button>}
        </div>
      )}
    </div>
  );
}
