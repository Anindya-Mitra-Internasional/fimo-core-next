import {newNotaDoc,toBytes,type Seg} from './stationery';
import {trayekName,ROUTE_DETAILS} from './nota-trayek';
const PLACEMENTS={
  "FULL_BODY": "Full Body",
  "SIDE_BODY": "Side Body",
  "LEFT_BODY": "Left Body",
  "RIGHT_BODY": "Right Body",
  "BACK_BODY": "Back Body",
  "HANDGRIP": "Handgrip",
  "SEAT_COVER": "Cover Kursi",
  "ACRYLIC_CENTER": "Akrilik Tengah",
  "ACRYLIC_DRIVER": "Akrilik Belakang Pengemudi",
  "CEILING_PANEL": "Ceiling Panel"
};
const formatRupiah=(n:string|undefined)=>n==null?"-":"Rp "+(new Intl.NumberFormat("id-ID",{maximumFractionDigits:0}).format as unknown as (s:string)=>string)(n);
// Komposisi Nota Dinas versi contoh resmi (PDF owner 9 Nov 2026 — "Nota Dinas -
// Legal PKS CV Winayasa"): judul + meta, paragraf pembuka berpenekanan
// bold/italic, tabel rincian per bus dalam grup Nomor Referensi, total 3 baris,
// pembayaran dengan terbilang, tanda tangan Manajer Transportasi, dan Lampiran
// (Ketentuan + Daftar Trayek) di halaman terpisah.
export const NOTA_SIGNER_NAME = "Wahyu Saktiaji";
export const NOTA_SIGNER_TITLE = "Manajer Transportasi";

export function fmtDateLong(iso: string | null | undefined): string {
  if (!iso) return "-";
  const d = new Date(iso.length === 10 ? iso + "T00:00:00Z" : iso);
  if (isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Jakarta" });
}

export interface NotaData {
  totals:{base:string;ppn:string;total:string;rounded_total:string;ppn_percent:number};
  number: string;
  created_at: string;
  body: {
    perihal?: string;
    catatan?: string;
    ref_no?: string;
    ref_date?: string;
    ref_perihal?: string;
    doc_date?: string;
  } | null;
  payment_terms: { skema?: string; deadline?: string | null; termin_deadlines?: string[] } | null;
}

export interface NotaBookingRow {
  brand_name: string;
  company_name: string | null;
  reference_no: string | null;
  placement: string;
  start_date: string;
  end_date: string; duration:number;
  pricing_snapshot: { basePrice?: string; ppn?: string; totalWithPpn?: string; duration?: number } | null;
  bus_no_polisi_snapshot?: string | null;
  bus_hull_no_snapshot?: string | null;
  bus_route_snapshot?: string | null;
  bus_route_detail_snapshot?: string | null;
  bus_snapshot_at?: string | null;
  branding_buses: { no_polisi: string; hull_no: string | null; route: string | null; route_detail?: string | null } | null;
}

/** Tanda tangan yang dibekukan saat sign (migration 0025 + 0026).
 * `title` = jabatan beku penandatangan; kosong berarti jabatan default.
 * Bila tidak ada, blok tanda tangan tetap teks seperti sebelumnya. */
export interface NotaSignature {
  png: Uint8Array;
  name: string;
  title?: string | null;
}

export async function buildNotaDinasPdf(
  nota: NotaData,
  rows: NotaBookingRow[],
  routeDetails?: Record<string, string>,
  signature?: NotaSignature,
): Promise<Uint8Array> {
  const body = nota.body ?? {};
  const terms = nota.payment_terms ?? {};
  const d = await newNotaDoc();
  d.plain("Nota Dinas", { size: 12, bold: true, gapAfter: 10 });
  d.metaRow("Nomor", nota.number);
  d.metaRow("Yth", "Legal PT Anindya Mitra Internasional");
  d.metaRow("Dari", "Manajer Unit Transportasi");
  d.metaRow("Hal", "Permohonan Pembuatan Perjanjian");
  d.rule();
  d.gap(8);

  const docDate = fmtDateLong(body.doc_date || nota.created_at);

  if (!rows.length) {
    // Nota tanpa booking: isi generik dari perihal/catatan tersimpan.
    d.para([{ t: "Salam sejahtera," }], { align: "left", gapAfter: 2 });
    d.para([{ t: body.perihal || "Pengajuan administrasi branding bus." }], { firstIndent: 36 });
    if (body.catatan) d.para([{ t: `Catatan: ${body.catatan}` }]);
    d.para([{ t: "Demikian surat permohonan ini kami sampaikan, atas bantuan dan kerjasamanya kami ucapkan terimakasih." }]);
    d.rule();
    d.gap(6);
    d.plain(`Yogyakarta, ${docDate}`);
    if (signature) {
      await d.image(signature.png, 150, 42);
      d.plain(signature.name);
    } else {
      d.gap(42);
      d.plain(NOTA_SIGNER_NAME);
    }
    d.plain(signature?.title || NOTA_SIGNER_TITLE, { italic: true });
    return toBytes(d.doc);
  }

  const companies = [...new Set(rows.map((r) => r.company_name || r.brand_name).filter(Boolean))].join(", ");
  const brands = [...new Set(rows.map((r) => r.brand_name).filter(Boolean))].join(", ");
  const placements = [...new Set(rows.map((r) => PLACEMENTS[r.placement as keyof typeof PLACEMENTS] ?? r.placement))];
  const periodStart = rows.map((r) => r.start_date).sort()[0];
  const periodEnd = rows.map((r) => r.end_date).sort().at(-1)!;
  const durations = rows.map((r) => r.pricing_snapshot?.duration ?? r.duration);
  const uniformDuration = durations.every((x) => x === durations[0]) ? durations[0] : null;

  const {base:sumBase,ppn:sumPpn,total:sumTotal,ppn_percent:ppnPercent}=nota.totals;
  const busRoute = (r: NotaBookingRow) => r.bus_snapshot_at ? r.bus_route_snapshot : r.bus_route_snapshot ?? r.branding_buses?.route;
  const busHull = (r: NotaBookingRow) => r.bus_snapshot_at ? r.bus_hull_no_snapshot : r.bus_hull_no_snapshot ?? r.branding_buses?.hull_no;
  const busPolice = (r: NotaBookingRow) => r.bus_snapshot_at ? r.bus_no_polisi_snapshot : r.bus_no_polisi_snapshot ?? r.branding_buses?.no_polisi;

  // --- Paragraf pembuka ---
  d.para([{ t: "Salam sejahtera," }], { align: "left", gapAfter: 2 });
  const intro: Seg[] = [];
  if (body.ref_no) {
    intro.push(
      { t: "Menindaklanjuti surat " },
      { t: body.ref_no, b: true },
      { t: " tanggal " },
      { t: fmtDateLong(body.ref_date), b: true },
      { t: ` perihal ${body.ref_perihal || "Persetujuan Syarat dan Kondisi"}, mohon dibuatkan surat perjanjian kerja sama pemasangan branding antara ` },
    );
  } else {
    intro.push({
      t: "Menindaklanjuti permohonan kerja sama branding bus Trans Jogja, mohon dibuatkan surat perjanjian kerja sama pemasangan branding antara ",
    });
  }
  intro.push(
    { t: "PT Anindya Mitra Internasional", b: true, i: true },
    { t: " dengan " },
    { t: companies, b: true, i: true },
    { t: " untuk jangka waktu Periode per " },
    { t: uniformDuration ? `${uniformDuration} Bulan` : "sesuai rincian pada tabel", b: true },
    { t: " yang dimulai " },
    { t: `dari ${fmtDateLong(periodStart)}`, b: true },
    { t: " " },
    { t: `Sampai ${fmtDateLong(periodEnd)}`, b: true },
    { t: ", iklan bus TransJogja " },
    { t: placements.join(", "), b: true },
    { t: " dengan materi " },
    { t: brands, b: true },
    { t: ", dengan rincian branding sebagai berikut:" },
  );
  d.para(intro, { firstIndent: 36, gapAfter: 8 });

  // --- Tabel rincian ---
  d.table({
    size: 9.5,
    cols: [{ w: 26 }, { w: 34 }, { w: 52 }, { w: 66 }, { w: 108 }, { w: 58 }, { w: 44 }, { w: 92.28 }],
    header: [
      "No",
      "Jalur",
      "Lambung",
      "No Pol",
      "Trayek",
      "Materi",
      "Durasi",
      uniformDuration ? `Harga Satuan/${uniformDuration} Bulan` : "Harga Satuan",
    ],
    rows: rows.map((r, i) => [
      String(i + 1),
      busRoute(r) ?? "—",
      busHull(r) ?? "—",
      busPolice(r) ?? "—",
      trayekName(busRoute(r)),
      r.brand_name,
      `${durations[i]} bulan`,
      formatRupiah(r.pricing_snapshot?.basePrice),
    ]),
    footers: [
      { label: "TOTAL NILAI TANPA PPN", value: formatRupiah(sumBase) },
      { label: `PPN ${ppnPercent}%`, value: formatRupiah(sumPpn) },
      { label: "TOTAL NILAI DENGAN PPN", value: formatRupiah(sumTotal) },
    ],
  });
  d.gap(8);

  // --- Pembayaran ---
  d.para([{ t: "Dengan metode pembayaran termin dengan rincian sebagai berikut:" }], { align: "left", gapAfter: 6 });
  if (terms.skema === "TIGA_TAHAP") {
    d.para(
      [
        { t: "Pembayaran untuk Perjanjian Kerja Sama (PKS) dengan periode " },
        { t: `${fmtDateLong(periodStart)} sampai ${fmtDateLong(periodEnd)}`, b: true },
        { t: ` senilai ${formatRupiah(sumTotal)} (` },
        { t: `${spellIndonesian(nota.totals.rounded_total)} Rupiah`, i: true },
        { t: ") sudah termasuk PPn dan PPh, dibayarkan dalam 3 (tiga) tahap termin dengan rincian sebagai berikut:" },
      ],
      { leftIndent: 18, hanging: 12 },
    );
    for (let i = 0; i < 3; i++) {
      const dl = terms.termin_deadlines?.[i]?.trim();
      d.para([{ t: `${i + 1}) Termin ${i + 1} — paling lambat: ${dl || "sesuai kesepakatan kedua belah pihak"}` }], {
        leftIndent: 18,
        hanging: 12,
        gapAfter: 2,
      });
    }
  } else {
    d.para(
      [
        { t: "1) Pembayaran untuk Perjanjian Kerja Sama (PKS) dengan periode " },
        { t: `${fmtDateLong(periodStart)} sampai ${fmtDateLong(periodEnd)}`, b: true },
        { t: ` dibayarkan 100% (seratus persen) senilai ${formatRupiah(sumTotal)} (` },
        { t: `${spellIndonesian(nota.totals.rounded_total)} Rupiah`, i: true },
        {
          t: `) sudah termasuk PPn dan PPh, dan akan dilakukan paling lambat 7 (tujuh) hari kerja setelah tanggal awal penayangan atau pada saat penandatanganan Perjanjian oleh Kedua Belah Pihak${
            terms.deadline ? ` atau paling lambat pada tanggal ${fmtDateLong(terms.deadline)}` : ""
          }.`,
        },
      ],
      { leftIndent: 18, hanging: 12 },
    );
  }
  if (body.catatan) d.para([{ t: `Catatan: ${body.catatan}` }], { gapAfter: 6 });

  d.para(
    [{ t: "Demikian surat permohonan ini kami sampaikan, atas bantuan dan kerjasamanya kami ucapkan terimakasih." }],
    { firstIndent: 36, gapAfter: 2 },
  );
  d.rule();
  d.gap(6);
  d.plain(`Yogyakarta, ${docDate}`);
  if (signature) {
    await d.image(signature.png, 150, 42);
    d.plain(signature.name);
  } else {
    d.gap(42);
    d.plain(NOTA_SIGNER_NAME);
  }
  d.plain(signature?.title || NOTA_SIGNER_TITLE, { italic: true });

  // --- Lampiran ---
  d.newPage();
  d.plain(`Lampiran : ${nota.number}`, { gapAfter: 16 });
  d.plain("Keterangan Tambahan :", { bold: true, gapAfter: 22 });
  d.para([{ t: "A.", b: true }, { t: "Ketentuan", b: true }], { align: "left", leftIndent: 18, gapAfter: 4 });
  const placementLabel = placements[0] ?? "Full Body";
  const ketentuan: Seg[][] = [
    [
      { t: "1. Akan dilaksanakan program branding iklan bus Trans Jogja sebanyak " },
      { t: `${rows.length} (${spellIndonesian(String(rows.length))})` },
      { t: ` unit bus dengan durasi sewa selama ${uniformDuration ? `${uniformDuration} Bulan` : "sesuai rincian pada tabel"}` },
    ],
    [{ t: "2. Trans Jogja " }, { t: "hanya", b: true }, { t: " menyediakan badan bus atau spacenya saja" }],
    [
      { t: `3. Harga ${placementLabel} ` },
      { t: "sudah", b: true },
      { t: ` termasuk penyewaan space iklan di Badan Bus Trans Jogja dengan Trayek dan Jalur yang sudah disepakati serta PPn sebesar ${ppnPercent}%` },
    ],
    [
      { t: `4. Harga ${placementLabel} ` },
      { t: "tidak", b: true },
      { t: " termasuk dengan biaya produksi, maintenance, biaya pemasangan sticker, bongkar pasang sticker dan perizinan" },
    ],
    [{ t: "5. Sticker dibuat untuk tidak menutupi bagian lampu dari rem bus" }],
    [{ t: "6. Tulisan Trans Jogja Istimewa di bagian body bus tidak boleh tertutupi oleh sticker" }],
    [
      {
        t: "7. PT. Anindya Mitra Internasional secara kooperatif siap memberikan segala update informasi terkait dengan hal yang menyangkut tentang branding bus tersebut",
      },
    ],
    [
      {
        t: "8. Diharuskan untuk berhati – hati terhadap pemasangan dan pencopotan sticker agar warna bus kembali seperti semula",
      },
    ],
  ];
  for (const k of ketentuan) d.para(k, { leftIndent: 35, hanging: 15, gapAfter: 2 });
  d.gap(16);
  d.para([{ t: "B.", b: true }, { t: "Daftar Trayek", b: true }], { align: "left", leftIndent: 18, gapAfter: 10 });
  const codes = new Set<string>();
  const details = new Map<string, string>();
  for (const [code, detail] of Object.entries(routeDetails ?? {})) {
    if (detail?.trim()) details.set(code.trim().toUpperCase(), detail.trim());
  }
  for (const row of rows) {
    const code = busRoute(row)?.trim().toUpperCase();
    if (!code) continue;
    codes.add(code);
    const legacy = row.branding_buses;
    const detail = row.bus_route_detail_snapshot?.trim() ||
      (!row.bus_snapshot_at && legacy?.route?.trim().toUpperCase() === code ? legacy.route_detail?.trim() : null);
    if (detail && !details.has(code)) details.set(code, detail);
  }
  if (!codes.size) d.para([{t:'Jalur bus belum tercatat pada booking ini.'}], {leftIndent:35});
  const order = new Intl.Collator('id', {numeric:true});
  [...codes].sort(order.compare).forEach((jalur, i) => {
    const detail = details.get(jalur) ?? ROUTE_DETAILS[jalur] ?? trayekName(jalur);
    const description = detail === jalur ? '' : ' — ' + detail;
    d.para([{ t: (i+1)+'. Rute Yang Dilewati Jalur '+jalur+description }], {
      align: "left",
      leftIndent: 35,
      hanging: 15,
      gapAfter: 4,
    });
  });

  return toBytes(d.doc);
}
function spellIndonesian(integer:string):string {
  const words=["","Satu","Dua","Tiga","Empat","Lima","Enam","Tujuh","Delapan","Sembilan","Sepuluh","Sebelas"];
  const speak=(n:bigint):string=>{
    if(n<12n)return words[Number(n)];
    if(n<20n)return speak(n-10n)+" Belas";
    if(n<100n)return (speak(n/10n)+" Puluh "+speak(n%10n)).trim();
    if(n<200n)return ("Seratus "+speak(n-100n)).trim();
    if(n<1000n)return (speak(n/100n)+" Ratus "+speak(n%100n)).trim();
    if(n<2000n)return ("Seribu "+speak(n-1000n)).trim();
    for(const [scale,label] of [[1000000000000000000n,"Kuintiliun"],[1000000000000000n,"Kuadriliun"],[1000000000000n,"Triliun"],[1000000000n,"Miliar"],[1000000n,"Juta"],[1000n,"Ribu"]] as const)
      if(n>=scale)return (speak(n/scale)+" "+label+" "+speak(n%scale)).trim();
    return "";
  };
  return speak(BigInt(integer)) || "Nol";
}
