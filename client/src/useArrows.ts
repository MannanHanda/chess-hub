import { useState, type MouseEvent, type PointerEvent } from "react";

interface Drawn { from: string; to: string; second: boolean }

const same = (one: Drawn, other: Drawn) => one.from === other.from && one.to === other.to;

/** Drawing the same arrow again rubs it out, or changes its colour if that is different. */
export function drawOver(arrows: Drawn[], arrow: Drawn): Drawn[] {
  const others = arrows.filter((one) => !same(one, arrow));
  const again = arrows.some((one) => same(one, arrow) && one.second === arrow.second);
  return again ? others : [...others, arrow];
}

/** The square of this board at a point on the screen. */
export function squareAt(board: Element, x: number, y: number): string | null {
  const square = document.elementsFromPoint(x, y).find((element): element is HTMLElement => element instanceof HTMLElement && element.dataset.square !== undefined && board.contains(element));
  return square?.dataset.square ?? null;
}

/**
 * Arrows drawn by dragging with the right button. Each position keeps its own,
 * so they are still there after stepping away and back. A left press clears them.
 */
export function useArrows(fen: string) {
  const [byPosition, setByPosition] = useState<Record<string, Drawn[]>>({});
  const [drawing, setDrawing] = useState<Drawn | null>(null);
  const arrows = byPosition[fen] ?? [];
  const keep = (list: Drawn[]) => setByPosition((all) => ({ ...all, [fen]: list }));
  const reach = (event: PointerEvent): Drawn | null => {
    const to = drawing && squareAt(event.currentTarget, event.clientX, event.clientY);
    // Firefox keeps Shift and right-click for its own menu, so Alt and Ctrl work too.
    return to ? { from: drawing.from, to, second: event.shiftKey || event.altKey || event.ctrlKey } : null;
  };

  const shown = drawing && drawing.to !== drawing.from ? [...arrows.filter((one) => !same(one, drawing)), drawing] : arrows;
  return {
    arrows: shown.map(({ from, to, second }) => ({ startSquare: from, endSquare: to, color: second ? "var(--arrow-second)" : "var(--arrow)" })),
    handlers: {
      onPointerDownCapture(event: PointerEvent) {
        if (event.button === 0 && arrows.length > 0) keep([]);
        const from = event.button === 2 ? squareAt(event.currentTarget, event.clientX, event.clientY) : null;
        if (!from) return;
        event.currentTarget.setPointerCapture(event.pointerId); // so letting go off the board is still noticed
        setDrawing({ from, to: from, second: false });
      },
      onPointerMove(event: PointerEvent) {
        if (!drawing) return;
        const now = reach(event) ?? { ...drawing, to: drawing.from };
        if (now.to !== drawing.to || now.second !== drawing.second) setDrawing(now);
      },
      onPointerUp(event: PointerEvent) {
        if (!drawing) return;
        const arrow = reach(event);
        if (arrow && arrow.to !== arrow.from) keep(drawOver(arrows, arrow));
        setDrawing(null);
        // Windows opens the right-click menu just after this, wherever the pointer is.
        const noMenu = (menu: Event) => menu.preventDefault();
        window.addEventListener("contextmenu", noMenu, { once: true });
        setTimeout(() => window.removeEventListener("contextmenu", noMenu), 100);
      },
      onPointerCancel: () => setDrawing(null),
      onContextMenu: (event: MouseEvent) => event.preventDefault(),
    },
  };
}
