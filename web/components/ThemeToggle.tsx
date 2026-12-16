"use client";

import { Moon, Sun } from "lucide-react";
import { useColors } from "./ColorMode";

export default function ThemeToggle() {
  const { dark, commit } = useColors();
  const theme = dark ? "dark" : "light";

  return (
    <button
      type="button"
      className="theme-btn"
      onClick={() => commit(dark ? "light" : "dark")}
      aria-label="Ganti tema terang / gelap"
      title="Ganti tema terang / gelap"
    >
      <span className={`theme-ico ${theme === "light" ? "show" : ""}`} aria-hidden>
        <Moon size={18} />
      </span>
      <span className={`theme-ico ${theme === "dark" ? "show" : ""}`} aria-hidden>
        <Sun size={18} />
      </span>
    </button>
  );
}
