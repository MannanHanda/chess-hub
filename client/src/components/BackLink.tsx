import type { ReactNode } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { Icon } from "./Icon.tsx";

interface Props { to: string; children: ReactNode; onBack?(): void }

/** Goes back to where you were on the last page, if that is the page it names. Otherwise it opens that page. */
export function BackLink({ to, children, onBack }: Props) {
  const navigate = useNavigate();
  const from = (useLocation().state as { from?: string } | null)?.from;
  const cameFromThere = from !== undefined && from.split("?")[0] === to.split("?")[0];
  return (
    <Link
      to={to} className="back-link"
      onClick={(event) => {
        if (!cameFromThere || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        if (onBack) onBack();
        else void navigate(-1);
      }}
    >
      <Icon name="back" /> {children}
    </Link>
  );
}
