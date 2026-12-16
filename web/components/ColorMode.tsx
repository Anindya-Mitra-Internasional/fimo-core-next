"use client";

import { createContext, useContext, useLayoutEffect, useState, type ReactNode } from "react";

export type ColorMode = "light" | "dark" | "system";
type Colors = {
  mode: ColorMode;
  dark: boolean;
  preview: (next: ColorMode | null) => void;
  commit: (next: ColorMode) => void;
};

const ColorContext = createContext<Colors | null>(null);

export function useColors() {
  const colors = useContext(ColorContext);
  if (!colors) throw new Error("ColorModeProvider diperlukan");
  return colors;
}

// Perangkat menyimpan pilihan mode, bukan hasil resolusi preferensi sistem.
export function ColorModeProvider({ initial, children }: { initial: ColorMode; children: ReactNode }) {
  const [mode, setMode] = useState(initial);
  const [draft, preview] = useState<ColorMode | null>(null);
  const [dark, setDark] = useState(initial === "dark");
  const active = draft ?? mode;

  useLayoutEffect(() => {
    const system = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = () => {
      const night = active === "dark" || (active === "system" && system.matches);
      document.documentElement.dataset.theme = night ? "dark" : "light";
      setDark(night);
    };
    apply();
    if (active !== "system") return;
    system.addEventListener("change", apply);
    return () => system.removeEventListener("change", apply);
  }, [active]);

  function commit(next: ColorMode) {
    document.cookie = `oms-theme=${next}; path=/; max-age=31536000; samesite=lax`;
    setMode(next);
    preview(null);
  }

  return <ColorContext.Provider value={{ mode, dark, preview, commit }}>{children}</ColorContext.Provider>;
}
