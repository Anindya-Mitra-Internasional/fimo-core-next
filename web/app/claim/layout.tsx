import StaffShell from "@/components/StaffShell";
import type { ReactNode } from "react";

export default function ClaimLayout({ children }: { children: ReactNode }) {
  // Each page checks its own permission, including the dashboard.
  return (
    <StaffShell>
      <div className="page-head">
        <div>
          <h1>
            Klaim <span className="grad-text">Subsidi</span>
          </h1>
          <p className="sub">Pengajuan subsidi operasional Trans Jogja — komponen biaya, bukti, verifikasi, persetujuan.</p>
        </div>
      </div>
      {children}
    </StaffShell>
  );
}
