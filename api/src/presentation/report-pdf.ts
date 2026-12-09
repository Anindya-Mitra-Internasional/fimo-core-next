import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { TRANSJOGJA_LOGO_PATHS } from "./transjogja-logo";

/**
 * Renderer PDF laporan enterprise FIMO (v2.8.0) — kop FIMO hijau,
 * tabel ber-zebra dengan header hijau, baris total, dan footer
 * nomor halaman. Dipakai export PDF menu Laporan agar siap kirim
 * ke client/atasan.
 */

const GREEN = rgb(0.055, 0.29, 0.192); // #0E4A31
const GREEN_DARK = rgb(0.04, 0.22, 0.145);
const INK = rgb(0.1, 0.11, 0.1);
const MUTED = rgb(0.42, 0.46, 0.43);
const ZEBRA = rgb(0.949, 0.969, 0.953);
const LINE = rgb(0.82, 0.85, 0.82);
const WHITE = rgb(1, 1, 1);

export interface ReportColumn {
  header: string;
  w: number; // lebar titik (points) — total harus ≈ lebar konten
  align?: "l" | "c" | "r";
}

export interface ReportPdfOptions {
  title: string;
  subtitle?: string;
  orientation?: "portrait" | "landscape";
  columns: ReportColumn[];
  rows: string[][];
  totalRow?: string[];
  fileNote?: string;
}

function wrap(text: string, font: PDFFont, size: number, maxW: number): string[] {
  const words = String(text ?? "").split(/\s+/).filter(Boolean);
  if (!words.length) return [""];
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const trial = cur ? cur + " " + w : w;
    if (font.widthOfTextAtSize(trial, size) > maxW && cur) {
      lines.push(cur);
      cur = w;
    } else cur = trial;
  }
  if (cur) lines.push(cur);
  return lines;
}

export async function buildReportPdf(opts: ReportPdfOptions): Promise<Uint8Array> {
  const landscape = opts.orientation === "landscape";
  const PW = landscape ? 841.89 : 595.28;
  const PH = landscape ? 595.28 : 841.89;
  const M = 40;
  const CW = PW - M * 2;
  const doc = await PDFDocument.create();
  const reg = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);

  const printedAt = new Date().toLocaleString("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Jakarta",
  });

  let page: PDFPage = doc.addPage([PW, PH]);
  let y = PH - M;

  const drawHeader = () => {
    // Pita kop hijau
    page.drawRectangle({ x: 0, y: PH - 54, width: PW, height: 54, color: GREEN });
    page.drawRectangle({ x: 0, y: PH - 58, width: PW, height: 4, color: GREEN_DARK });
    // Logo dari varian bagian bawah SVG TransJogja yang dilampirkan; warna
    // dijadikan putih agar terbaca pada pita hijau FIMO.
    const logoScale = 0.0035;
    TRANSJOGJA_LOGO_PATHS.forEach((path) => page.drawSvgPath(path, {
      x: M - 5000 * logoScale,
      y: PH + 25,
      scale: logoScale,
      color: WHITE,
    }));
    page.drawText("FIMO", { x: M + 50, y: PH - 38, size: 19, font: bold, color: WHITE });
    page.drawText("Fleet Integrated Management & Operations", { x: M + 112, y: PH - 38, size: 9.5, font: reg, color: WHITE });
    const right1 = "PT ANINDYA MITRA INTERNASIONAL";
    const right2 = "Unit Transportasi Trans Jogja — Yogyakarta";
    page.drawText(right1, { x: PW - M - bold.widthOfTextAtSize(right1, 9.5), y: PH - 30, size: 9.5, font: bold, color: WHITE });
    page.drawText(right2, { x: PW - M - reg.widthOfTextAtSize(right2, 8.5), y: PH - 43, size: 8.5, font: reg, color: WHITE });
    y = PH - 58;
    // Judul laporan
    y -= 24;
    page.drawText(opts.title, { x: M, y, size: 15, font: bold, color: INK });
    y -= 14;
    const sub = opts.subtitle ?? "";
    if (sub) page.drawText(sub, { x: M, y, size: 9, font: reg, color: MUTED });
    y -= 8;
    page.drawLine({ start: { x: M, y }, end: { x: M + CW, y }, thickness: 1.4, color: GREEN });
    y -= 6;
  };

  const SIZE = 8.5;
  const LH = SIZE + 2.5;
  const PADX = 4;
  const PADY = 3;

  const drawRow = (cells: string[], font: PDFFont, fill: typeof ZEBRA | null, textColor: typeof INK, isHeader = false) => {
    const wrapped = cells.map((c, i) => wrap(c, font, SIZE, opts.columns[i].w - PADX * 2));
    const rowH = Math.max(...wrapped.map((l) => l.length), 1) * LH + PADY * 2;
    if (y - rowH < M + 18) {
      page = doc.addPage([PW, PH]);
      drawHeader();
      drawRow(opts.columns.map((c) => c.header), bold, GREEN, WHITE, true);
    }
    let cx = M;
    cells.forEach((c, i) => {
      const col = opts.columns[i];
      if (fill) page.drawRectangle({ x: cx, y: y - rowH, width: col.w, height: rowH, color: fill });
      page.drawRectangle({ x: cx, y: y - rowH, width: col.w, height: rowH, borderWidth: 0.5, borderColor: LINE });
      wrapped[i].forEach((ln, li) => {
        const tw = font.widthOfTextAtSize(ln, SIZE);
        const align = isHeader ? "c" : col.align ?? "l";
        const tx = align === "l" ? cx + PADX : align === "r" ? cx + col.w - PADX - tw : cx + (col.w - tw) / 2;
        page.drawText(ln, { x: tx, y: y - PADY - SIZE + 2 - li * LH, size: SIZE, font, color: textColor });
      });
      cx += col.w;
    });
    y -= rowH;
  };

  drawHeader();
  drawRow(opts.columns.map((c) => c.header), bold, GREEN, WHITE, true);
  opts.rows.forEach((r, i) => drawRow(r, reg, i % 2 === 1 ? ZEBRA : null, INK));
  if (opts.totalRow) drawRow(opts.totalRow, bold, ZEBRA, INK);

  if (opts.fileNote) {
    y -= 12;
    page.drawText(opts.fileNote, { x: M, y, size: 8, font: reg, color: MUTED });
  }

  // Footer semua halaman
  const pages = doc.getPages();
  pages.forEach((p, i) => {
    const left = "FIMO — Fleet Integrated Management & Operations • PT Anindya Mitra Internasional";
    const mid = `Dicetak ${printedAt} WIB`;
    const right = `Halaman ${i + 1} dari ${pages.length}`;
    p.drawLine({ start: { x: M, y: 30 }, end: { x: PW - M, y: 30 }, thickness: 0.6, color: LINE });
    p.drawText(left, { x: M, y: 20, size: 7.5, font: reg, color: MUTED });
    p.drawText(mid, { x: (PW - reg.widthOfTextAtSize(mid, 7.5)) / 2, y: 20, size: 7.5, font: reg, color: MUTED });
    p.drawText(right, { x: PW - M - reg.widthOfTextAtSize(right, 7.5), y: 20, size: 7.5, font: reg, color: MUTED });
  });

  return doc.save();
}
