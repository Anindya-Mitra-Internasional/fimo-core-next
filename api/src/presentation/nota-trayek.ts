// Master trayek Trans Jogja — port persis dari legacy `trayek-master.js`
// (repo dashboard-branding-transjogja-v.2.0). Kode trayek = field `route` bus di OMS
// (warisan `jalurBus` legacy). Jangan ubah nama tanpa keputusan owner: ini data master.
export interface Trayek {
  code: string;
  name: string;
}

export const TRAYEK_MASTER: Trayek[] = [
  { code: "1A", name: "Malioboro - Prambaman" },
  { code: "1B", name: "Bandara Adi Sucipto - Taman Pintar" },
  { code: "2A", name: "Terminal Condongcatur - XT Square via Malioboro" },
  { code: "2B", name: "Terminal Condongcatur - XT Square" },
  { code: "3A", name: "Bandara Adi Sucipto - Terminal Ngabean" },
  { code: "3B", name: "Terminal Giwangan - Terminal Condongcatur" },
  { code: "4A", name: "Terminal Giwangan - Condongcatur via UGM" },
  { code: "4B", name: "Condongcatur - Terminal Giwangan via UGM" },
  { code: "5A", name: "Terminal Jombor - Janti" },
  { code: "5B", name: "Terminal Jombor -Bandara Adi Sucipto" },
  { code: "6", name: "Gamping - Malioboro" },
  { code: "8", name: "Terminal Jombor - Terminal Ngabean" },
  { code: "9", name: "Terminal Jombor - Terminal Giwangan" },
  { code: "10", name: "Gamping - Kusumanegara" },
  { code: "11", name: "Terminal Giwangan - RS Panti Rapih" },
  { code: "12", name: "Condongcatur - Pakem" },
  { code: "13", name: "TGP Stadion Godean - Malioboro" },
  { code: "14", name: "Bandara Adi Sucipto - Terminal Pakem" },
  { code: "15", name: "Terminal Palbapang - Malioboro" },
  { code: "L-1", name: "Terminal Jombor - Malioboro" },
  { code: "CAD AMI", name: "Bus Cadangan PT AMI" },
  { code: "CAD JTT", name: "Bus Cadangan PT JTT" },
];

export function findTrayek(code: string | null | undefined): Trayek | null {
  const norm = String(code ?? "").trim().toUpperCase();
  if (!norm) return null;
  return TRAYEK_MASTER.find((t) => t.code.toUpperCase() === norm) ?? null;
}

/** Nama trayek untuk kolom Trayek; strip dipercantik jadi " – " seperti dokumen contoh. */
export function trayekName(code: string | null | undefined): string {
  const t = findTrayek(code);
  if (!t) return code?.trim() || "—";
  return t.name.replace(/\s*-\s*/g, " – ");
}

// Detail rute jalan-per-jalan untuk Lampiran B Nota Dinas.
// SUMBER: contoh resmi Nota Dinas Legal PKS CV Winayasa (diberikan owner 9 Nov 2026).
// Jalur lain BELUM ada data detailnya — jangan mengarang; tambah di sini bila owner
// memberikan daftar rute resminya.
export const ROUTE_DETAILS: Record<string, string> = {
  "5B":
    "Terminal Jombor – Jl. Padjajaran (Ringroad Utara) – Jl. Nyi Tjondrolukito – Jl. Jembatan Baru UGM – Jl. Kesehatan – Jl. Bhinneka Tunggal Ika – Jl. Persatuan – Jl. Kaliurang – Jl. Padjajaran (Ringroad Utara) – Terminal Condongcatur – Jl. Padjajaran (Ringroad Utara) – Jl. Seturan Raya – Jl. Selokan Mataram – Jl. Babarsari – Jl. Raya Solo Yogyakarta – Jl Airport Adisucipto – Park & Ride Adisucipto – Jl. Raya Solo Yogyakarta – Janti Bawah - Jl. Laksda Adisucipto – Jl. Urip Sumoharjo – Jl. Jend Sudirman – Jl Suroto – Jl. Yos Sudarso – Jl Suroto – Jl. Cik Di Tiro – Jl. Terban – Jl. DR Sardjito – Jl. RW Monginsidi – Jl. Magelang – Terminal Jombor",
};
