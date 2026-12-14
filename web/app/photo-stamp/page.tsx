import StampFrame from "./StampFrame";
import {withRequestFeedback} from '@/lib/page-feedback';
import { Camera, Expand } from "lucide-react";
import { requireContext } from "@/lib/platform";

/**
 * Photo Stamp di dalam shell OMS: aplikasi mandiri untuk stempel foto dan
 * laporan lembur disajikan dari /photo-stamp-overtime/. Aplikasi berjalan di
 * iframe agar sidebar dan navigasi OMS tetap terlihat; prosesnya client-side.
 */
async function PhotoStampPage() {
  await requireContext("photo_stamp.view");
  return (
    <>
      <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", marginBottom: 12 }}>
        <h1 style={{ margin: 0, display: "flex", alignItems: "center", gap: 9 }}>
          <Camera size={21} /> PhotoStamp — Laporan Lembur
        </h1>
        <span className="tag">Proses lokal di browser</span>
        <span style={{ flex: 1 }} />
        <a className="btn secondary small" href="/photo-stamp-overtime/index.html" target="_blank" rel="noreferrer">
          <Expand size={14} /> Buka di tab baru
        </a>
      </div>
      <div
        className="card"
        style={{ padding: 0, overflow: "hidden", borderRadius: 16 }}
      >
        <StampFrame />
      </div>
    </>
  );
}

export default withRequestFeedback(PhotoStampPage);
