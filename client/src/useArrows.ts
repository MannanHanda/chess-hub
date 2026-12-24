import { useState, type MouseEvent, type PointerEvent } from "react";
import { noteDrawn } from "./components/ArrowTip.tsx";

/** An arrow, or a marked square when it starts and ends in the same place. "second" is the other colour. */
export interface Drawn { from: string; to: string; second: boolean }

const same = (one: Drawn, other: Drawn) => one.from === other.from && one.to === other.to;

/** Drawing the same thing again rubs it out, or changes its colour if that is different. */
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
 * Arrows and marked squares, drawn with the right button. Each position keeps its own,
 * so they are still there after stepping away and back. A left press clears them.
 */
export function useArrows(fen: string) {
  const [byPosition, setByPosition] = useState<Record<string, Drawn[]>>({});
  const [drawing, setDrawing] = useState<(Drawn & { left: boolean }) | null>(null);
  const arrows = byPosition[fen] ?? [];
  const keep = (list: Drawn[]) => setByPosition((all) => ({ ...all, [fen]: list }));
  // Firefox keeps Shift and right-click for its own menu, so Alt and Ctrl work too.
  const held = (event: PointerEvent) => event.shiftKey || event.altKey || event.ctrlKey;

  const shown = drawing && drawing.to !== drawing.from ? [...arrows.filter((one) => !same(one, drawing)), drawing] : arrows;
  return {
    arrows: shown.filter((one) => one.from !== one.to),
    squares: arrows.filter((one) => one.from === one.to),
    handlers: {
      onPointerDownCapture(event: PointerEvent) {
        if (event.button === 0 && arrows.length > 0) keep([]);
        const from = event.button === 2 ? squareAt(event.currentTarget, event.clientX, event.clientY) : null;
        if (!from) return;
        event.currentTarget.setPointerCapture(event.pointerId); // so letting go off the board is still noticed
        setDrawing({ from, to: from, second: held(event), left: false });
      },
      onPointerMove(event: PointerEvent) {
        if (!drawing) return;
        const to = squareAt(event.currentTarget, event.clientX, event.clientY) ?? drawing.from;
        const second = drawing.second || held(event); // once held, it can be let go at any time
        if (to !== drawing.to || second !== drawing.second) setDrawing({ from: drawing.from, to, second, left: drawing.left || to !== drawing.from });
      },
      onPointerUp(event: PointerEvent) {
        if (!drawing) return;
        const to = squareAt(event.currentTarget, event.clientX, event.clientY);
        // Dragging away and back again is a change of mind, not a marked square.
        if (to && !(to === drawing.from && drawing.left)) {
          keep(drawOver(arrows, { from: drawing.from, to, second: drawing.second || held(event) }));
          noteDrawn();
        }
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
