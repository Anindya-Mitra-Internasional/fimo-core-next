import {withRequestFeedback} from '@/lib/page-feedback';
import ActionForm from '@/components/ActionForm';
import { ClipboardList, ScrollText } from "lucide-react";
import {apiRequest,staffContext} from "@/lib/bus";
import ConfirmDelete from "@/components/ConfirmDelete";
import NotaSignModal from "@/components/dashboard/NotaSignModal";
import {createNota,mutateNota,record,photo} from "./actions";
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

async function DocumentsPage({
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
  const notesResponse=await apiRequest('/branding/nota');
  if(!notesResponse.ok)throw new Error("Gagal membaca Nota Dinas.");
  type Nota={body?:{perihal?:string;catatan?:string};id:string,number:string,status:string,replaces:string|null,signed_at:string|null,signed_by_name:string|null,branding_bookings:{brand_name:string;reference_no:string|null}|null,payment_terms:{skema?:string}};
  const {notas,mySignature}=await notesResponse.json() as {notas:Nota[],mySignature:{has:boolean;canSign:boolean;previewUrl:string|null;displayName:string}};
  const bookingGroups=new Map<string,{booking:BRow;busCount:number}>();
  for(const b of bookings){const key=b.transaction_id??b.reference_no??b.id;const item=bookingGroups.get(key);if(item)item.busCount++;else bookingGroups.set(key,{booking:b,busCount:1});}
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

      <div className="card" style={{ marginBottom: 16 }}>
        <h3 className="section-title" style={{ marginTop: 0 }}>
          <ScrollText size={18} /> Nota Dinas ke Legal
        </h3>
        {canManage && (
          <ActionForm action={createNota} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(170px,1fr))", gap: 12, marginBottom: 14 }}>
            <div>
              <label htmlFor="n_booking">Booking terkait</label>
              <select id="n_booking" name="booking_id">
                <option value="">— tanpa booking —</option>
                {[...bookingGroups.values()].map(({ booking: b, busCount }) => (
                  <option key={b.id} value={b.id}>
                    {b.reference_no ?? "REF-—"} - {b.company_name ?? b.brand_name} - {b.start_date} s.d. {b.end_date} ({busCount} bus)
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="n_skema">Skema pembayaran</label>
              <select id="n_skema" name="skema">
                <option value="SEKALI">1 kali</option>
                <option value="TIGA_TAHAP">3 tahap</option>
              </select>
            </div>
            <div>
              <label htmlFor="n_perihal">Perihal</label>
              <input id="n_perihal" name="perihal" />
            </div>
            <div>
              <label htmlFor="n_ref">No. surat referensi klien</label>
              <input id="n_ref" name="ref_no" placeholder="17/WM/PM/2026" />
            </div>
            <div>
              <label htmlFor="n_refdate">Tanggal surat referensi</label>
              <input id="n_refdate" name="ref_date" type="date" />
            </div>
            <div>
              <label htmlFor="n_refperihal">Perihal surat referensi</label>
              <input id="n_refperihal" name="ref_perihal" placeholder="Persetujuan Syarat dan Kondisi" />
            </div>
            <div>
              <label htmlFor="n_docdate">Tanggal nota dinas</label>
              <input id="n_docdate" name="doc_date" type="date" />
              <small className="muted">Menentukan nomor dan terkunci setelah dibuat. Kosongkan untuk hari ini (WIB).</small>
            </div>
            <div>
              <label htmlFor="n_deadline">Batas pembayaran (skema 1x)</label>
              <input id="n_deadline" name="pay_deadline" type="date" />
            </div>
            <div>
              <label htmlFor="n_t1">Batas termin 1 (skema 3 tahap)</label>
              <input id="n_t1" name="termin_1" placeholder="cth. 7 Mei 2026" />
            </div>
            <div>
              <label htmlFor="n_t2">Batas termin 2</label>
              <input id="n_t2" name="termin_2" />
            </div>
            <div>
              <label htmlFor="n_t3">Batas termin 3</label>
              <input id="n_t3" name="termin_3" />
            </div>
            <div>
              <label htmlFor="n_catatan">Catatan</label>
              <input id="n_catatan" name="catatan" />
            </div>
            <div style={{ alignSelf: "end" }}>
              <button className="btn primary" type="submit">Buat Nota Dinas</button>
            </div>
          </ActionForm>
        )}
        <div style={{ overflowX: "auto" }}>
          <table className="dt-table">
            <thead><tr><th>Nomor</th><th>Booking</th><th>Skema</th><th>Status</th><th>Dokumen</th>{canManage && <th>Aksi</th>}</tr></thead>
            <tbody>
              {(notas ?? []).map((n) => (
                <tr key={n.id}>
                  <td className="small-text">{n.number}{n.replaces && <div>Menggantikan <a href={`/api/branding/nota/${n.replaces}/pdf`}>{notas.find(old=>old.id===n.replaces)?.number??"Nota FINAL"}</a></div>}</td>
                  <td>
                    {(n.branding_bookings as unknown as { brand_name: string } | null)?.brand_name ?? "-"}
                    {(n.branding_bookings as unknown as { reference_no: string | null } | null)?.reference_no && (
                      <div className="ref-mono muted">{(n.branding_bookings as unknown as { reference_no: string }).reference_no}</div>
                    )}
                  </td>
                  <td>{(n.payment_terms as { skema?: string })?.skema === "TIGA_TAHAP" ? "3 tahap" : "1 kali"}</td>
                  <td>
                    <span className={`tag ${n.status === "FINAL" ? "on" : ""}`}>{n.status}</span>
                    {(n as { signed_at?: string | null }).signed_at && (
                      <div className="small-text muted">
                        Ditandatangani • {(n as { signed_by_name?: string | null }).signed_by_name ?? "—"} ·{" "}
                        {new Date((n as { signed_at: string }).signed_at).toLocaleDateString("id-ID")}
                      </div>
                    )}
                  </td>
                  <td>
                    <a className="btn ghost small" href={`/api/branding/nota/${n.id}/pdf`} target="_blank" rel="noreferrer">PDF</a>
                  </td>
                  {canManage && (
                    <td>
                      {n.status !== "FINAL" ? (
                        <div style={{ display: "flex", gap: 6 }}>
                          <details><summary>Edit</summary><ActionForm action={mutateNota.bind(null,n.id,"edit")}><label>Perihal<input name="perihal" defaultValue={n.body?.perihal??""}/></label><label>Catatan<input name="catatan" defaultValue={n.body?.catatan??""}/></label><button className="btn small">Simpan</button></ActionForm></details>
                          <NotaSignModal
                            notaId={n.id}
                            number={n.number}
                            brandLabel={(n.branding_bookings as unknown as { brand_name: string } | null)?.brand_name ?? "-"}
                            skema={(n.payment_terms as { skema?: string })?.skema === "TIGA_TAHAP" ? "3 tahap" : "1 kali"}
                            status={n.status}
                            signedByName={(n as { signed_by_name?: string | null }).signed_by_name ?? null}
                            signedAt={(n as { signed_at?: string | null }).signed_at ?? null}
                            mySignature={mySignature}
                          />
                          <ActionForm action={mutateNota.bind(null,n.id,"final")}>

                            <button className="btn small" type="submit">Finalkan</button>
                          </ActionForm>
                          <ConfirmDelete action={mutateNota.bind(null,n.id,"delete")} message={`Nota Dinas ${n.number} (draf) akan dihapus permanen.`} />
                        </div>
                      ) : (
                        <div><span className="muted small-text">Terkunci</span><ActionForm action={mutateNota.bind(null,n.id,"replace")}><button className="btn ghost small">Buat surat pengganti</button></ActionForm></div>
                      )}
                    </td>
                  )}
                </tr>
              ))}
              {(notas ?? []).length === 0 && <tr><td colSpan={6} className="muted">Belum ada Nota Dinas.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      <h3 className="section-title"><ClipboardList size={18}/> Dokumen Administrasi per Transaksi
      </h3>
      <p className="muted small-text" style={{ marginTop: -4, marginBottom: 12 }}>
        Satu baris per Nomor Referensi — grup yang sama dengan History dan Bookings. Perluas baris untuk
        mengunggah dokumen administrasi klien (PKS, Invoice, Bukti Transfer, Kwitansi, Faktur Pajak).
      </p>
      {canManage && (
        <ActionForm action={record} style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 14 }}>
          <input name="brand_name" placeholder="Nama brand" required style={{ maxWidth: 220 }} />
          <input name="company_name" placeholder="Nama PT" style={{ maxWidth: 220 }} />
          <button className="btn" type="submit">Buat record</button>
        </ActionForm>
      )}
      <div style={{ marginBottom: 16 }}>
        <BrandingDocumentsTable groups={docGroups} canManage={canManage} />
      </div>

      <div className="card">
        <h3 style={{ marginTop: 0 }}>Foto Branding Bus</h3>
        {canManage && (
          <ActionForm action={photo} style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 12 }}>
            <select name="bus_id" required style={{ maxWidth: 220 }}>
              <option value="">— pilih bus —</option>
              {(buses ?? []).map((b) => (
                <option key={b.id} value={b.id}>{b.no_polisi}</option>
              ))}
            </select>
            <input type="file" name="file" accept="image/jpeg,image/png" required style={{ maxWidth: 260 }} />
            <button className="btn" type="submit">Unggah foto</button>
          </ActionForm>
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

export default withRequestFeedback(DocumentsPage);
