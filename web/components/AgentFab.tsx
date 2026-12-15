"use client";

import {usePathname} from "next/navigation";
import {useFeedbackRouter as useRouter} from "@/lib/feedback-router";
import { useEffect, useRef, useState } from "react";
import { Bot } from "lucide-react";

const STORAGE_KEY = "fimo-agent-fab-pos";
const SIZE = 56;
const MARGIN = 8;

interface Pos {
  left: number;
  top: number;
}

function clamp(pos: Pos): Pos {
  const maxLeft = Math.max(MARGIN, window.innerWidth - SIZE - MARGIN);
  const maxTop = Math.max(MARGIN, window.innerHeight - SIZE - MARGIN - (window.innerWidth <= 860 ? 82 : 0));
  return {
    left: Math.min(Math.max(MARGIN, pos.left), maxLeft),
    top: Math.min(Math.max(MARGIN, pos.top), maxTop),
  };
}

/**
 * Tombol melayang FIMO Agent — tampil di semua layar (mobile & desktop)
 * untuk akun yang punya akses modul Agent. Bisa digeser ke posisi mana pun
 * (pointer mouse/sentuh), posisi terakhir diingat di localStorage. Ketukan
 * tanpa geser membuka halaman Agent. Komponen ini sengaja ringan: satu
 * tombol, tanpa library tambahan.
 */
export default function AgentFab({ show }: { show: boolean }) {
  const path = usePathname();
  const router = useRouter();
  const [pos, setPos] = useState<Pos | null>(null);
  const drag = useRef<{ dx: number; dy: number; moved: boolean; origin: Pos | null } | null>(null);
  const suppressClick = useRef(false);

  // Pulihkan posisi tersimpan; jaga tetap di dalam layar saat resize.
  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const saved = JSON.parse(raw) as Pos;
        if (Number.isFinite(saved.left) && Number.isFinite(saved.top)) setPos(clamp(saved));
      }
    } catch {
      /* abaikan */
    }
    const onResize = () => setPos((p) => (p ? clamp(p) : p));
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  if (!show) return null;
  if (path === "/agent" || path.startsWith("/agent/")) return null;

  const onPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    suppressClick.current = false;
    const rect = e.currentTarget.getBoundingClientRect();
    drag.current = { dx: e.clientX - rect.left, dy: e.clientY - rect.top, moved: false, origin: pos };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const d = drag.current;
    if (!d) return;
    const next = { left: e.clientX - d.dx, top: e.clientY - d.dy };
    if (!d.moved) {
      const rect = e.currentTarget.getBoundingClientRect();
      if (Math.abs(next.left - rect.left) + Math.abs(next.top - rect.top) < 5) return;
      d.moved = true;
    }
    setPos(clamp(next));
  };

  const onPointerUp = (event: React.PointerEvent<HTMLButtonElement>) => {
    const d = drag.current;
    drag.current = null;
    if (d?.moved) {
      suppressClick.current = true;
      if (window.innerWidth <= 860 && event.clientY >= window.innerHeight - 80) {
        setPos(null);
        try { localStorage.removeItem(STORAGE_KEY); } catch { /* penyimpanan diblokir */ }
        return;
      }
      setPos((p) => {
        if (p) {
          try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(p));
          } catch {
            /* abaikan */
          }
        }
        return p;
      });
    }
  };

  const onClick = (event: React.MouseEvent<HTMLButtonElement>) => {
    if (suppressClick.current && event.detail !== 0) {
      suppressClick.current = false;
      return;
    }
    router.push("/agent");
  };

  return (
    <button
      type="button"
      className="agent-fab"
      data-docked={!pos}
      style={pos ? { left: pos.left, top: pos.top, right: "auto", bottom: "auto" } : undefined}
      aria-label="Buka FIMO Agent"
      title="FIMO Agent — ketuk untuk membuka, seret untuk memindah"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={() => {
        if (drag.current) setPos(drag.current.origin);
        drag.current = null;
      }}
      onClick={onClick}
    >
      <Bot size={26} strokeWidth={2.1} />
    </button>
  );
}
