import { CLAIM_STATUS_LABELS } from "@/lib/claim";
import type { ReactNode } from "react";


/** Pill status standar FIMO. Tone memakai token warna existing globals.css. */
export type BadgeTone = "ok" | "warn" | "danger" | "info" | "neutral";

export function StatusBadge({ tone, children }: { tone: BadgeTone; children: ReactNode }) {
  return <span className={`pill pill-${tone}`}>{children}</span>;
}

const BRANDING_TONES: Record<string, BadgeTone> = {
  BOOKING: "neutral",
  PROSES: "warn",
  BERJALAN: "info",
  SELESAI: "ok",
};

/** Status booking branding SESUDAH effectiveStatus() (kode tampil apa adanya seperti UI lama). */
export function BrandingStatusBadge({ status }: { status: string }) {
  return <StatusBadge tone={BRANDING_TONES[status] ?? "neutral"}>{status}</StatusBadge>;
}

const SPM_TONES: Record<string, BadgeTone> = {
  Disetujui: "ok",
  Disanggah: "danger",
  Rejected: "danger",
  "Klarifikasi Diajukan": "info",
  Matched: "info",
  "Pending Review": "warn",
  "Requires Clarification": "warn",
  Unmatched: "neutral",
};

export function SpmStatusBadge({ status }: { status: string }) {
  const label = status === "Rejected" ? "Rejected (GUGUR)" : status;
  return <StatusBadge tone={SPM_TONES[status] ?? "neutral"}>{label}</StatusBadge>;
}

const CLAIM_TONES: Record<string, BadgeTone> = {
  DRAFT: "neutral",
  SUBMITTED: "info",
  IN_REVIEW: "warn",
  REVISION_REQUIRED: "warn",
  APPROVED: "ok",
  REJECTED: "danger",
  COMPLETED: "ok",
};

export function ClaimStatusBadge({ status }: { status: string }) {
  return <StatusBadge tone={CLAIM_TONES[status] ?? "neutral"}>{CLAIM_STATUS_LABELS[status] ?? status}</StatusBadge>;
}
