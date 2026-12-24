import type { ReactNode } from "react";
import { Link, useLocation, type LinkProps } from "react-router";
import { loadGamePage, useGameDoor } from "../gameDoor.ts";

interface Props extends Omit<LinkProps, "to" | "state" | "id"> {
  id: number;
  /** Names this spot on the page. The same game can be linked from several. */
  door: string;
  children?: ReactNode;
}

/** A link to a game. The board grows out of the small board inside it, or out of the link itself. */
export function GameLink({ id, door, ...rest }: Props) {
  const { pathname, search } = useLocation();
  const { prepare, open } = useGameDoor();
  const from = pathname + search;
  return (
    <Link
      {...rest} to={`/games/${id}`} state={{ from }} data-door={`${door}-${id}`}
      onPointerEnter={() => void loadGamePage()} onPointerDown={() => void prepare(id)}
      onClick={(event) => {
        // Ctrl, Shift or the middle button ask for a new tab, so leave those to the browser.
        if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        void open(id, from, event.currentTarget.querySelector<HTMLElement>(".board-square") ?? event.currentTarget);
      }}
    />
  );
}
