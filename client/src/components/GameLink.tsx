import type { ReactNode } from "react";
import { Link, useLocation, type LinkProps } from "react-router";
import { gameAddress, loadGamePage, useGameDoor } from "../gameDoor.ts";

interface Props extends Omit<LinkProps, "to" | "state" | "id"> {
  id: number;
  /** Names this spot on the page. The same game can be linked from several. */
  door: string;
  /** Opens the game after this many moves, not at the start. */
  move?: number;
  /** What the board grows out of, when it isn't inside the link. */
  growFrom?: () => HTMLElement | null;
  children?: ReactNode;
}

/** A link to a game. The board grows out of the small board inside it, or out of the link itself. */
export function GameLink({ id, door, move, growFrom, ...rest }: Props) {
  const { pathname, search } = useLocation();
  const { prepare, open } = useGameDoor();
  const from = pathname + search;
  return (
    <Link
      {...rest} to={gameAddress(id, move)} state={{ from }} data-door={`${door}-${id}`}
      onPointerEnter={() => void loadGamePage()} onPointerDown={() => void prepare(id)}
      onClick={(event) => {
        // Ctrl, Shift or the middle button ask for a new tab, so leave those to the browser.
        if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        void open(id, from, growFrom?.() ?? event.currentTarget.querySelector<HTMLElement>(".board-square") ?? event.currentTarget, move);
      }}
    />
  );
}
