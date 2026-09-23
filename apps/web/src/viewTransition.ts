import { flushSync } from "react-dom";

type TransitionUpdate = () => void;

export type SeatTransitionKind = "expand" | "collapse";

export function seatViewTransitionName(id: string): string {
  return `vt-seat-${id.replace(/[^a-zA-Z0-9_-]/g, "-")}`;
}

export function withViewTransition(update: TransitionUpdate, kind: SeatTransitionKind): void {
  if (typeof document.startViewTransition !== "function") {
    update();
    return;
  }
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    update();
    return;
  }
  const root = document.documentElement;
  if (!root.dataset.vtAnchor) {
    const anchor = document.querySelector(".seat.expanded .seat-bio")?.getAttribute("data-anchor");
    if (anchor) root.dataset.vtAnchor = anchor;
  }
  root.dataset.vt = kind;
  const clear = () => {
    if (root.dataset.vt === kind) delete root.dataset.vt;
    delete root.dataset.vtAnchor;
  };
  try {
    const transition = document.startViewTransition(() => {
      flushSync(update);
    });
    void transition.finished.finally(clear);
  } catch {
    clear();
    update();
  }
}
