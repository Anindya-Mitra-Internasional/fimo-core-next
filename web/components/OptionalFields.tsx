"use client";

import { useState, type ReactNode } from "react";
import { useAppearance } from "./Appearance";

// Satu set input agar draf tetap ada ketika gaya dipratinjau atau dibatalkan.
export default function OptionalFields({ className, title, initiallyOpen = false, children }: {
  className: string; title: string; initiallyOpen?: boolean; children: ReactNode;
}) {
  const { classic } = useAppearance();
  const [expanded, setExpanded] = useState(initiallyOpen);
  return <details className={className} open={classic || expanded}
    onToggle={event => { if (!classic) setExpanded(event.currentTarget.open); }}>
    <summary hidden={classic}>{title}</summary>
    {children}
  </details>;
}
