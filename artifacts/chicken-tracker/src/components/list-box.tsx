import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { ChevronDown } from "lucide-react";

/**
 * Wraps a table or list so it is:
 *  - collapsed by default, behind a "Show list (N)" bar
 *  - scrollable left–right on small screens (with a swipe hint when needed)
 * The open/closed choice is remembered for this browser session, so a list
 * you opened stays open while you move around the app.
 */
export function ListBox({ id, label = "list", children }: { id: string; label?: string; children: ReactNode }) {
  const storageKey = `spf-listbox:${id}`;
  const [open, setOpen] = useState<boolean>(() => {
    try { return sessionStorage.getItem(storageKey) === "1"; } catch { return false; }
  });
  const [count, setCount] = useState<number | null>(null);
  const contentRef = useRef<HTMLDivElement>(null);

  // Count rows (table body rows, or the items of a list) — even while hidden.
  useLayoutEffect(() => {
    const el = contentRef.current;
    if (!el) return;
    const first = el.firstElementChild;
    let n: number | null = null;
    if (first?.tagName === "TABLE") n = first.querySelectorAll(":scope > tbody > tr").length;
    else if (first) n = first.children.length;
    if (n !== count) setCount(n);
  });

  const toggle = () => {
    setOpen(o => {
      const next = !o;
      try { sessionStorage.setItem(storageKey, next ? "1" : "0"); } catch { /* ignore */ }
      return next;
    });
  };

  return (
    <div className="w-full max-w-full min-w-0">
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        className="w-full flex items-center justify-between gap-3 px-4 py-2.5 text-sm font-medium text-foreground bg-muted/30 hover:bg-muted/50 border-y border-border transition-colors"
      >
        <span>
          {open ? "Hide" : "Show"} {label}
          {count !== null && <span className="text-muted-foreground font-normal"> ({count})</span>}
        </span>
        <ChevronDown className={`w-4 h-4 text-muted-foreground transition-transform ${open ? "" : "-rotate-90"}`} />
      </button>
      <div hidden={!open}>
        <ScrollX contentRef={contentRef}>{children}</ScrollX>
      </div>
    </div>
  );
}

/** Left–right scrolling for wide tables/lists on phones, with a swipe hint. */
export function ScrollX({ children, contentRef }: { children: ReactNode; contentRef?: RefObject<HTMLDivElement | null> }) {
  const ownRef = useRef<HTMLDivElement>(null);
  const ref = contentRef ?? ownRef;
  const [wide, setWide] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const check = () => setWide(el.scrollWidth > el.clientWidth + 4);
    check();
    const ro = new ResizeObserver(check);
    ro.observe(el);
    if (el.firstElementChild) ro.observe(el.firstElementChild);
    return () => ro.disconnect();
  }, [ref]);

  return (
    <>
      {wide && (
        <p className="px-4 pt-2 text-[11px] text-muted-foreground">Swipe left or right to see everything →</p>
      )}
      <div
        ref={ref}
        className="spf-scroll-x overflow-x-auto overscroll-x-contain max-w-full"
        style={{ WebkitOverflowScrolling: "touch" }}
      >
        {children}
      </div>
    </>
  );
}
