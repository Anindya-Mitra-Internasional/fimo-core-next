import {withRequestFeedback} from '@/lib/page-feedback';
import StaffShell from "@/components/StaffShell";
import type { ReactNode } from "react";
import { requireContext, claimRead } from "@/lib/claim-server";

async function ClaimLayout({ children }: { children: ReactNode }) {
  await requireContext("claim.dashboard.view");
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

export default withRequestFeedback(ClaimLayout);
