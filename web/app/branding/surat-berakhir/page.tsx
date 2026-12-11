import {withRequestFeedback} from '@/lib/page-feedback';
import ActionForm from '@/components/ActionForm';
import Link from "next/link";
import {staffContext,apiRequest} from "@/lib/bus";
const NOTA_SIGNER_NAME="Wahyu Saktiaji",NOTA_SIGNER_TITLE="Manajer Transportasi";
type Member={company_name:string|null;brand_name:string;reference_no:string;start_date:string;end_date:string;bus_no_polisi_snapshot:string;bus_hull_no_snapshot:string|null;branding_buses?:null};
type Letter={id:string;end_date:string;file_name:string;created_at:string;actor:{display_name:string;username:string}};
async function ExpirationLetterPreview({ searchParams }: { searchParams: Promise<{ ref?: string; end?: string }> }) {
  const ctx = await staffContext();
  const { ref = "", end: requestedEnd } = await searchParams;
  const response=await apiRequest('/branding/expiration/preview?'+new URLSearchParams({ref,end:requestedEnd??''}));
  if(!response.ok)throw new Error("Gagal memuat surat.");
  const {rows,history:letterHistory}=await response.json() as {rows:Member[];history:Letter[]};
  const start = rows.map((r) => r.start_date).sort()[0];
  const end = rows.map((r) => r.end_date).sort().at(-1);
  const label = (d?: string) => d ? new Intl.DateTimeFormat("id-ID", { dateStyle: "long", timeZone: "Asia/Jakarta" }).format(new Date(`${d}T00:00:00+07:00`)) : "—";
  const company = rows[0]?.company_name || rows[0]?.brand_name || "—";
  return <section className="card expiration-letter-preview">
      <p><Link href={`/branding/bookings?ref=${encodeURIComponent(ref)}${requestedEnd ? `&end=${encodeURIComponent(requestedEnd)}` : ""}`}>← Kembali ke transaksi</Link></p>
    <h1>Pratinjau Surat Pemberitahuan</h1>
    {!rows.length ? <p className="notice err">Transaksi tidak ditemukan atau Anda tidak memiliki akses.</p> : <>
      <h2>Perihal: Pemberitahuan Berakhirnya Masa Pemasangan Branding</h2>
      <p>Dengan hormat, sehubungan dengan kerja sama pemasangan media branding pada armada Trans Jogja, bersama ini kami informasikan bahwa masa pemasangan branding {company} akan berakhir pada tanggal {label(end)}, dengan rincian sebagai berikut:</p>
      <dl><dt>Nama Perusahaan</dt><dd>{company}</dd><dt>Nomor Referensi</dt><dd>{rows[0].reference_no || ref}</dd><dt>Periode Pemasangan</dt><dd>{label(start)} s.d. {label(end)}</dd><dt>Jumlah Armada</dt><dd>{rows.length} unit</dd><dt>Daftar Armada</dt><dd>{rows.map((r) => { const bus = r.branding_buses as unknown as { no_polisi?: string; hull_no?: string | null } | null; return `${r.bus_no_polisi_snapshot ?? bus?.no_polisi ?? "-"}${r.bus_hull_no_snapshot ?? bus?.hull_no ? ` (lambung ${r.bus_hull_no_snapshot ?? bus?.hull_no})` : ""}`; }).join(", ")}</dd></dl>
      <p>Berkenaan dengan hal tersebut, kami mohon konfirmasi mengenai rencana kelanjutan atau perpanjangan masa pemasangan branding dimaksud sebelum periode kerja sama berakhir. Konfirmasi tersebut diperlukan sebagai dasar bagi kami dalam melakukan penyesuaian administrasi, penjadwalan, serta pengelolaan media branding pada armada Trans Jogja.</p>
      <p>Demikian pemberitahuan ini kami sampaikan. Atas perhatian dan kerja sama yang telah terjalin, kami mengucapkan terima kasih.</p>
      <p>Hormat kami,<br />PT Anindya Mitra Internasional<br /><br /><br />{NOTA_SIGNER_NAME}<br />{NOTA_SIGNER_TITLE}</p>
      {ctx.permissions.includes("branding.documents.manage") && <ActionForm method="post" action={`/api/branding/expiration/${encodeURIComponent(ref)}/pdf${end ? `?end=${encodeURIComponent(end)}` : ""}`} target="_blank"><button className="btn primary" type="submit">Buat / Unduh PDF</button></ActionForm>}
      {!!letterHistory?.length && <div className="expiration-letter-history"><h3>Riwayat surat transaksi</h3>{letterHistory.map((letter) => { const actor = letter.actor as unknown as { display_name?: string; username?: string } | null; return <p key={letter.id}><a href={`/api/branding/expiration/${encodeURIComponent(ref)}/pdf?end=${encodeURIComponent(letter.end_date)}`} target="_blank" rel="noreferrer">{letter.file_name}</a> · {label(letter.end_date)} · {new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeZone: "Asia/Jakarta" }).format(new Date(letter.created_at))} · {actor?.display_name || actor?.username || "Pengguna"}</p>; })}</div>}
    </>}
  </section>;
}

export default withRequestFeedback(ExpirationLetterPreview);
