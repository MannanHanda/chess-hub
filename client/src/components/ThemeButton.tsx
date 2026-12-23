import { useState } from "react";
import { Icon } from "./Icon.tsx";

const isDark = () => {
  const chosen = document.documentElement.dataset.theme;
  return chosen ? chosen === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
};

/** Switches light and dark. index.html reads the choice back before the first paint. */
export function ThemeButton() {
  const [dark, setDark] = useState(isDark);
  const label = dark ? "Use the light theme" : "Use the dark theme";
  return (
    <button
      type="button" className="btn bare icon-only" aria-label={label} title={label}
      onClick={() => {
        const next = dark ? "light" : "dark";
        document.documentElement.dataset.theme = next;
        try { localStorage.setItem("theme", next); } catch { /* private windows may refuse: the choice lasts until reload */ }
        setDark(!dark);
      }}
    >
      <Icon name={dark ? "sun" : "moon"} />
    </button>
  );
}
