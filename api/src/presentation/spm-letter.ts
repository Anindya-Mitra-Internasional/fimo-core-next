import { PDFDocument,StandardFonts,rgb } from "pdf-lib";
import { buildReportPdf } from "./report-pdf";
import { TRANSJOGJA_LOGO_PATHS } from "./transjogja-logo";
export interface AppendixFinding {
 occurred_date:string;occurred_time:string|null;fleet_no:string;operator:string;violation_code:string;status:string;clarification:boolean;eligible:boolean;
 dishub_evidence:string|null;operator_evidence:string|null;dishub_duration_min:number|null;operator_duration_min:number|null
}
function formatDurationMin(n:number|null){if(n===null)return "—";return n<60?n+" mnt":Math.floor(n/60)+" jam"+(n%60?" "+n%60+" mnt":"");}
const GREEN = rgb(0.055, 0.29, 0.192);
const INK = rgb(0.1, 0.11, 0.1);
const MUTED = rgb(0.42, 0.46, 0.43);

function wrap(text: string, font: Awaited<ReturnType<PDFDocument["embedFont"]>>, size: number, width: number) {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (line && font.widthOfTextAtSize(candidate, size) > width) { lines.push(line); line = word; }
    else line = candidate;
  }
  if (line) lines.push(line);
  return lines;
}

export async function renderSpmLetter(month:string,findings:AppendixFinding[],summaryRows:string[][],totalRow:string[]){
 const periodLabel=new Date(month+"-01T00:00:00Z").toLocaleDateString("id-ID",{month:"long",year:"numeric",timeZone:"UTC"});
  const letter = await PDFDocument.create();
  const regular = await letter.embedFont(StandardFonts.Helvetica);
  const bold = await letter.embedFont(StandardFonts.HelveticaBold);
  const page = letter.addPage([595.28, 841.89]);
  const M = 48;
  page.drawRectangle({ x: 0, y: 785, width: 595.28, height: 56, color: GREEN });
  const scale = 0.0035;
  TRANSJOGJA_LOGO_PATHS.forEach((path) => page.drawSvgPath(path, { x: M - 5000 * scale, y: 866, scale, color: rgb(1, 1, 1) }));
  page.drawText("FIMO", { x: M + 50, y: 810, size: 19, font: bold, color: rgb(1, 1, 1) });
  page.drawText("Fleet Integrated Management & Operations", { x: M + 112, y: 813, size: 8.5, font: regular, color: rgb(1, 1, 1) });
  page.drawText("PT ANINDYA MITRA INTERNASIONAL", { x: 367, y: 826, size: 7.2, font: bold, color: rgb(1, 1, 1) });
  page.drawText("Unit Transportasi Trans Jogja", { x: 407, y: 811, size: 7.2, font: regular, color: rgb(1, 1, 1) });
  let y = 758;
  const write = (text: string, options: { bold?: boolean; size?: number; color?: typeof INK; indent?: number; gap?: number } = {}) => {
    const size = options.size ?? 10;
    const font = options.bold ? bold : regular;
    const lines = wrap(text, font, size, 595.28 - M * 2 - (options.indent ?? 0));
    for (const line of lines) { page.drawText(line, { x: M + (options.indent ?? 0), y, size, font, color: options.color ?? INK }); y -= size + 4; }
    y -= options.gap ?? 3;
  };
  write(`Nomor: DRAFT`, { bold: true });
  write("Lampiran: 1 (satu) bendel");
  write(`Hal: Permohonan Klarifikasi Pelanggaran SPM Trans Jogja Bulan ${periodLabel}`, { bold: true, gap: 10 });
  write("Kepada:", { bold: true });
  write("Yth. Kepala Dinas Perhubungan Daerah DIY");
  write("di Yogyakarta", { gap: 10 });
  write("Dengan hormat,");
  write(`Menindaklanjuti laporan pemantauan CCTV dan pengawasan bus Trans Jogja periode ${periodLabel}, bersama ini kami sampaikan hasil rekonsiliasi data pelanggaran Standar Pelayanan Minimal antara data regulator dan laporan operator.`);
  write("Ringkasan hasil rekonsiliasi dan nilai denda yang telah disetujui:", { gap: 4 });
  const tableTop = y;
  const widths = [130, 112, 112, 145];
  const tableRows = [["Operator", "Pelanggaran disetujui", "Klarifikasi diajukan", "Nilai denda"], ...summaryRows, totalRow];
  const rowH = 24;
  tableRows.forEach((row, ri) => {
    let x = M;
    row.forEach((cell, ci) => {
      page.drawRectangle({ x, y: y - rowH + 5, width: widths[ci], height: rowH, color: ri === 0 ? GREEN : ri === tableRows.length - 1 ? rgb(0.92, 0.96, 0.93) : rgb(1, 1, 1), borderWidth: 0.4, borderColor: rgb(0.8, 0.84, 0.8) });
      page.drawText(cell, { x: x + 5, y: y - 9, size: 7.4, font: ri === 0 || ri === tableRows.length - 1 ? bold : regular, color: ri === 0 ? rgb(1, 1, 1) : INK });
      x += widths[ci];
    });
    y -= rowH;
  });
  y -= 8;
  write(`Nilai denda yang tercantum merupakan akumulasi temuan berstatus Disetujui berdasarkan tarif pelanggaran yang tersimpan di FIMO. Temuan OP-006 dengan durasi perbaikan operator kosong atau di bawah 03:00 berstatus Klarifikasi Diajukan (gugur dari penetapan) dan tidak masuk nilai denda.`);
  write("Rincian perbandingan data regulator, data operator, dan status tiap kejadian disertakan pada Lampiran A.");
  write("Demikian surat klarifikasi ini kami sampaikan. Atas perhatian dan kerja sama yang baik, kami ucapkan terima kasih.", { gap: 12 });
  write("Yogyakarta, ____________________", { indent: 230, gap: 16 });
  write("PT Anindya Mitra Internasional,", { indent: 230, bold: true });
  write("\n\n", { indent: 230 });
  write("____________________________", { indent: 230 });
  write("Direktur Utama", { indent: 230 });
  page.drawLine({ start: { x: M, y: 42 }, end: { x: 547, y: 42 }, thickness: 0.6, color: rgb(0.82, 0.85, 0.82) });
  page.drawText(`Draf laporan rekonsiliasi FIMO · ${periodLabel}`, { x: M, y: 28, size: 7.5, font: regular, color: MUTED });

  const summaryPdf = await buildReportPdf({
    title: "Lampiran A — Laporan Rekonsiliasi Pelanggaran SPM",
    subtitle: `Periode ${periodLabel} · data regulator dibandingkan dengan laporan operator · nilai denda hanya dari status Disetujui`,
    orientation: "landscape",
    columns: [
      { header: "No", w: 24, align: "c" }, { header: "Tanggal / Waktu", w: 82, align: "c" },
      { header: "Armada", w: 60, align: "c" }, { header: "Operator", w: 80, align: "l" },
      { header: "Kode", w: 48, align: "c" }, { header: "Durasi Regulator", w: 76, align: "c" },
      { header: "Durasi Operator", w: 76, align: "c" }, { header: "Status", w: 82, align: "c" },
      { header: "Bukti Regulator / Operator", w: 200, align: "l" },
    ],
    rows: findings.map((f, i) => [
      String(i + 1), `${f.occurred_date}${f.occurred_time ? ` ${f.occurred_time}` : ""}`, f.fleet_no,
      f.operator, f.violation_code, formatDurationMin(f.dishub_duration_min),
      formatDurationMin(f.operator_duration_min), f.clarification ? "Klarifikasi Diajukan (gugur dari penetapan)" : f.status === "Rejected" ? "Rejected (GUGUR)" : f.status,
      `Regulator: ${f.dishub_evidence ?? "-"} | Operator: ${f.operator_evidence ?? "Belum ada data"}`,
    ]),
    fileNote: "Kode OP-006: durasi perbaikan operator kosong atau < 180 menit = Klarifikasi Diajukan (gugur dari penetapan); tepat 180 menit atau lebih tetap diperiksa sebagai pelanggaran.",
  });
  const appendix = await PDFDocument.load(summaryPdf);
  const report = await PDFDocument.create();
  const [letterPage] = await report.copyPages(letter, [0]); report.addPage(letterPage);
  const appendixPages = await report.copyPages(appendix, appendix.getPageIndices());
  appendixPages.forEach((p) => report.addPage(p));
  return report.save();
}
