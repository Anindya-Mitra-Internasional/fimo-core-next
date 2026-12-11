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
  prominentTransitLogo?: boolean;
  columnGroups?: {label:string; start:number; count:number}[];
}

function wrap(text: string, font: PDFFont, size: number, maxW: number): string[] {
  const words = String(text ?? "").split(/\s+/).filter(Boolean);
  if (!words.length) return [""];
  const lines: string[] = [];
  let cur = "";
  const segments=words.flatMap(word=>{
    const parts:string[]=[];
    let part="";
    for(const char of word){
      if(part && font.widthOfTextAtSize(part+char,size)>maxW){parts.push(part);part="";}
      part+=char;
    }
    if(part)parts.push(part);
    return parts;
  });
  for (const w of segments) {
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
    const logoScale = opts.prominentTransitLogo ? 0.008 : 0.0035;
    TRANSJOGJA_LOGO_PATHS.forEach((path) => page.drawSvgPath(path, {
      x: M - 5000 * logoScale,
      y: opts.prominentTransitLogo ? PH + 92 : PH + 25,
      scale: logoScale,
      color: WHITE,
    }));
    page.drawText("FIMO", { x: M + (opts.prominentTransitLogo ? 108 : 50), y: PH - 38, size: opts.prominentTransitLogo ? 10 : 19, font: bold, color: WHITE });
    if (!opts.prominentTransitLogo) page.drawText("Fleet Integrated Management & Operations", { x: M + 112, y: PH - 38, size: 9.5, font: reg, color: WHITE });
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

  const drawCells = (lines: string[][], font: PDFFont, fill: typeof ZEBRA | null, textColor: typeof INK, isHeader = false) => {
    const height = Math.max(1, ...lines.map(cell => cell.length)) * LH + PADY * 2;
    let x = M;
    lines.forEach((cell, i) => {
      const col = opts.columns[i];
      page.drawRectangle({x, y:y-height, width:col.w, height, color:fill ?? undefined, borderColor:LINE, borderWidth:0.5});
      cell.forEach((ln, j) => {
        const width = font.widthOfTextAtSize(ln, SIZE);
        const align = isHeader ? "c" : col.align;
        const tx = align === "c" ? x+(col.w-width)/2 : align === "r" ? x+col.w-PADX-width : x+PADX;
        page.drawText(ln, {x:tx,y:y-PADY-SIZE+2-j*LH,size:SIZE,font,color:textColor});
      });
      x += col.w;
    });
    y -= height;
  };
  const safeText=(text:string,font:PDFFont)=>Array.from(text.replaceAll("≤","<="),ch=>{
    try {font.encodeText(ch);return ch;} catch {return "?";}
  }).join("");
  const linesFor=(cells:string[],font:PDFFont)=>cells.map((c,i)=>wrap(safeText(c,font),font,SIZE,opts.columns[i].w-PADX*2));
  const startTable=()=>{
    drawHeader();
    if(opts.columnGroups){
      for(const group of opts.columnGroups){
        const x=M+opts.columns.slice(0,group.start).reduce((sum,c)=>sum+c.w,0);
        const width=opts.columns.slice(group.start,group.start+group.count).reduce((sum,c)=>sum+c.w,0);
        page.drawRectangle({x,y:y-16,width,height:16,color:GREEN_DARK,borderColor:LINE,borderWidth:.5});
        page.drawText(group.label,{x:x+(width-bold.widthOfTextAtSize(group.label,SIZE))/2,y:y-11,size:SIZE,font:bold,color:WHITE});
      }
      y-=16;
    }
    drawCells(linesFor(opts.columns.map(c=>c.header),bold),bold,GREEN,WHITE,true);
  };
  startTable();
  const drawRow=(cells:string[],font:PDFFont,fill:typeof ZEBRA|null)=>{
    const lines=linesFor(cells,font);
    let remaining=Math.max(1,...lines.map(c=>c.length));
    while(remaining>0){
      if(y-M-18 < LH+PADY*2){page=doc.addPage([PW,PH]);startTable();}
      const count=Math.min(remaining,Math.floor((y-M-18-PADY*2)/LH));
      drawCells(lines.map(c=>c.splice(0,count)),font,fill,INK);
      remaining-=count;
    }
  };
  opts.rows.forEach((r,i)=>drawRow(r,reg,i%2===1?ZEBRA:null));
  if(opts.totalRow)drawRow(opts.totalRow,bold,ZEBRA);

  if (opts.fileNote) {
    y -= 12;
    page.drawText(opts.fileNote, { x: M, y, size: 8, font: reg, color: MUTED });
  }

  // Footer semua halaman
  const pages = doc.getPages();
  pages.forEach((p, i) => {
    const left = opts.prominentTransitLogo ? "Trans Jogja · FIMO" : "FIMO — Fleet Integrated Management & Operations • PT Anindya Mitra Internasional";
    const mid = `Dicetak ${printedAt} WIB`;
    const right = `Halaman ${i + 1} dari ${pages.length}`;
    p.drawLine({ start: { x: M, y: 30 }, end: { x: PW - M, y: 30 }, thickness: 0.6, color: LINE });
    p.drawText(left, { x: M, y: 20, size: 7.5, font: reg, color: MUTED });
    p.drawText(mid, { x: (PW - reg.widthOfTextAtSize(mid, 7.5)) / 2, y: 20, size: 7.5, font: reg, color: MUTED });
    p.drawText(right, { x: PW - M - reg.widthOfTextAtSize(right, 7.5), y: 20, size: 7.5, font: reg, color: MUTED });
  });

  return doc.save();
}
