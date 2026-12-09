import { ClipboardList, ScrollText } from "lucide-react";
import {apiRequest,staffContext} from "@/lib/bus";
import {record,photo} from "./actions";
import { DOC_TYPES, effectiveStatus } from "@/lib/branding";
import BrandingDocumentsTable, { type DocGroup, type DocSlot } from "@/components/dashboard/BrandingDocumentsTable";

const OK: Record<string, string> = {
  "nota-dibuat": "Nota Dinas dibuat.",
  "nota-diubah": "Nota Dinas diperbarui.",
  "nota-final": "Nota Dinas difinalkan (sekarang terkunci).",
  "nota-dihapus": "Nota Dinas dihapus.",
  "nota-ditandatangani": "Nota Dinas ditandatangani.",
  "record-dibuat": "Record administrasi dibuat.",
  "dokumen-diunggah": "Dokumen diunggah.",
  "dokumen-dihapus": "Dokumen dihapus.",
  "foto-diunggah": "Foto branding diunggah.",
};
const ERR: Record<string, string> = {
  izin: "Anda tidak memiliki izin.",
  wajib: "Field wajib / berkas belum dipilih.",
  duplikat: "Record brand + PT tersebut sudah ada.",
  ukuran: "Ukuran berkas melebihi batas (PKS 2 MB; dokumen lain & foto 500 KB).",
  tipe: "Tipe berkas tidak sesuai (dokumen wajib PDF; foto JPG/PNG).",
  unggah: "Gagal mengunggah ke storage.",
  final: "Nota Dinas FINAL terkunci dan tidak dapat diubah/dihapus.",
  "ttd-kosong": "Anda belum mengunggah TTD — atur di Manajemen User.",
  "ttd-tidak-diizinkan": "Penandatanganan untuk akun Anda dinonaktifkan oleh admin.",
  gagal: "Operasi gagal.",
  "gagal-hapus": "Gagal menghapus.",
};

export default async function DocumentsPage({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string; error?: string; msg?: string }>;
}) {
  const sp = await searchParams;
  const ctx=await staffContext();
  const canManage=ctx.permissions.includes("branding.documents.manage");
  const response=await apiRequest('/branding/documents');
  if(!response.ok)throw new Error("Gagal memuat dokumen administrasi.");
  const {records,docs,photos,buses,bookings}=await response.json() as {
    records:{id:string,brand_name:string,company_name:string|null}[],
    docs:{id:string,record_id:string,doc_type:string,file_name:string}[],
    photos:{id:string,file_name:string,no_polisi:string}[],
    buses:{id:string,no_polisi:string}[],bookings:BRow[]};
  const docOf = (recordId: string, type: string) =>
    (docs ?? []).find((d) => d.record_id === recordId && d.doc_type === type);

  // Grup dokumen per transaksi — kunci grup SAMA dengan tabel transaksi
  // (Bookings/History): transaction_id || reference_no || id booking, agar
  // kedua halaman saling terhubung lewat referensi yang sama.
  const normKey = (v: string | null | undefined) => (v ?? "").trim().toLocaleLowerCase("id-ID");
  const recordByClient = new Map<string, NonNullable<typeof records>[number]>();
  for (const r of records ?? []) recordByClient.set(`${normKey(r.brand_name)}|${normKey(r.company_name)}`, r);
  type BRow = {
    id: string; bus_id: string; transaction_id: string | null; reference_no: string | null;
    brand_name: string; company_name: string | null; start_date: string; end_date: string; status: string;
  };
  const groupsMap = new Map<string, BRow[]>();
  for (const b of (bookings ?? []) as unknown as BRow[]) {
    const key = b.transaction_id || b.reference_no || `TANPA-REFERENSI-${b.id}`;
    groupsMap.set(key, [...(groupsMap.get(key) ?? []), b]);
  }
  const docsOf = (recordId: string | null): Record<string, DocSlot | null> => {
    const out: Record<string, DocSlot | null> = {};
    for (const t of DOC_TYPES) {
      const d = recordId ? docOf(recordId, t) : undefined;
      out[t] = d ? { id: d.id, fileName: d.file_name, storagePath: d.id } : null;
    }
    return out;
  };
  const usedRecords = new Set<string>();
  const docGroups: DocGroup[] = [...groupsMap.entries()].map(([key, members]) => {
    const first = members[0];
    const rec = recordByClient.get(`${normKey(first.brand_name)}|${normKey(first.company_name)}`);
    if (rec) usedRecords.add(rec.id);
    const statuses = new Set(members.map((m) => effectiveStatus(m.status, m.end_date)));
    const status = [...statuses].every((s) => s === "SELESAI")
      ? "SELESAI"
      : statuses.size === 1
        ? [...statuses][0]
        : "BERAGAM";
    return {
      key,
      referenceNo: first.reference_no,
      brandName: first.brand_name,
      companyName: first.company_name,
      startDate: first.start_date,
      endDate: first.end_date,
      status,
      busCount: new Set(members.map((m) => m.bus_id)).size,
      recordId: rec?.id ?? null,
      docs: docsOf(rec?.id ?? null),
    };
  });
  // Record administrasi tanpa grup booking tetap tampil sebagai baris sendiri.
  for (const r of records ?? []) {
    if (usedRecords.has(r.id)) continue;
    docGroups.push({
      key: `record-${r.id}`,
      referenceNo: null,
      brandName: r.brand_name,
      companyName: r.company_name,
      startDate: null,
      endDate: null,
      status: null,
      busCount: null,
      recordId: r.id,
      docs: docsOf(r.id),
    });
  }

  return (
    <>
      {sp.ok && <div className="alert ok">{OK[sp.ok] ?? "Berhasil."}{sp.msg ? <div className="small-text">{sp.msg}</div> : null}</div>}
      {sp.error && <div className="alert error">{ERR[sp.error] ?? sp.error}{sp.msg ? <div className="small-text">{sp.msg}</div> : null}</div>}

      <h3 className="section-title"><ClipboardList size={18}/> Dokumen Administrasi per Transaksi
      </h3>
      <p className="muted small-text" style={{ marginTop: -4, marginBottom: 12 }}>
        Satu baris per Nomor Referensi — grup yang sama dengan History dan Bookings. Perluas baris untuk
        mengunggah dokumen administrasi klien (PKS, Invoice, Bukti Transfer, Kwitansi, Faktur Pajak).
      </p>
      {canManage && (
        <form action={record} style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 14 }}>
          <input name="brand_name" placeholder="Nama brand" required style={{ maxWidth: 220 }} />
          <input name="company_name" placeholder="Nama PT" style={{ maxWidth: 220 }} />
          <button className="btn" type="submit">Buat record</button>
        </form>
      )}
      <div style={{ marginBottom: 16 }}>
        <BrandingDocumentsTable groups={docGroups} canManage={canManage} />
      </div>

      <div className="card">
        <h3 style={{ marginTop: 0 }}>Foto Branding Bus</h3>
        {canManage && (
          <form action={photo} style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 12 }}>
            <select name="bus_id" required style={{ maxWidth: 220 }}>
              <option value="">— pilih bus —</option>
              {(buses ?? []).map((b) => (
                <option key={b.id} value={b.id}>{b.no_polisi}</option>
              ))}
            </select>
            <input type="file" name="file" accept="image/jpeg,image/png" required style={{ maxWidth: 260 }} />
            <button className="btn" type="submit">Unggah foto</button>
          </form>
        )}
        {(photos ?? []).length === 0 ? (
          <p className="muted">Belum ada foto.</p>
        ) : (
          <div style={{ display: "flex", gap: 14, flexWrap: "wrap" }}>
            {(photos ?? []).map((p) => (
              <div key={p.id} className="small-text">
                <a href={`/api/branding/documents/${p.id}/content`} target="_blank" rel="noreferrer">
                  {p.file_name}
                </a>
                <div className="muted">{p.no_polisi}</div>
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
}