"use client";

import { useEffect, useRef } from "react";

export default function StampFrame() {
  const frame = useRef<HTMLIFrameElement>(null);
  function syncTheme() {
    // The sandbox has an opaque origin. Send only the visual preference.
    frame.current?.contentWindow?.postMessage({
      type: "fimo-stamp-theme",
      dark: document.documentElement.dataset.theme === "dark",
    }, "*");
  }
  useEffect(() => {
    const observer = new MutationObserver(syncTheme);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    syncTheme();
    return () => observer.disconnect();
  }, []);

  return (
    <iframe
      ref={frame}
      onLoad={syncTheme}
      src="/photo-stamp-overtime/index.html"
      className="stamp-frame"
      title="PhotoStamp — Laporan Lembur"
      sandbox="allow-scripts allow-downloads"
      style={{
        display: "block",
        width: "100%",
        height: "max(400px, calc(100dvh - 225px))",
        border: 0,
        background: "var(--surface)",
      }}
    />
  );
}
