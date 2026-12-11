"use client";
import {clientFetch} from '@/lib/client-request';

import { useState } from "react";
import { FileText, ScrollText } from "lucide-react";
import {editDocument} from "@/lib/docx";

type Member = {
  noPolisi: string | null;
  busType: string | null;
  placement: string;
  startDate: string;
  endDate: string;
  duration: number;
  pricing: { mediaBus?: string; basePrice?: string; ppn?: string; totalWithPpn?: string } | null;
};
type PricingEntry = { mediaBus: string; spaceIklan: string; durations: Record<string, string> };
type LetterData = {
  kind: "penawaran" | "konfirmasi";
  reference: string | null;
  company: string;
  letterDate: string;
  ppn: string; total:string; rounded_total:string;
  members: Member[];
  pricing: { entries: PricingEntry[]; ppnEnabled: boolean; ppnPercent: number } | null;
};

const WORD_NS = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const rupiahNumber = (value: string | undefined) => value == null ? "-" : new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 }).format(value as unknown as number);
const rupiah = (value: string | undefined) => value == null ? "-" : `Rp.${new Intl.NumberFormat("id-ID", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value as unknown as number)}`;
const placementName: Record<string, string> = {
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
const monthName: Record<string, string> = { "1": "1 Bulan", "3": "3 Bulan", "6": "6 Bulan", "12": "12 Bulan" };

function textOf(element: Element) {
  return Array.from(element.getElementsByTagNameNS(WORD_NS, "t"), (text) => text.textContent ?? "").join("");
}

function setParagraphText(paragraph: Element, value: string) {
  const nodes = Array.from(paragraph.getElementsByTagNameNS(WORD_NS, "t"));
  if (!nodes.length) {
    const run = paragraph.ownerDocument!.createElementNS(WORD_NS, "w:r");
    const text = paragraph.ownerDocument!.createElementNS(WORD_NS, "w:t");
    text.textContent = value;
    run.append(text);
    paragraph.append(run);
    return;
  }
  nodes[0].textContent = value;
  if (value.startsWith(" ") || value.endsWith(" ")) nodes[0].setAttributeNS("http://www.w3.org/XML/1998/namespace", "xml:space", "preserve");
  for (const node of nodes.slice(1)) node.textContent = "";
}

function setCellText(cell: Element, value: string) {
  const paragraphs = Array.from(cell.getElementsByTagNameNS(WORD_NS, "p"));
  if (!paragraphs.length) return;
  setParagraphText(paragraphs[0], value);
  for (const paragraph of paragraphs.slice(1)) setParagraphText(paragraph, "");
}

function setRowCells(row: Element, values: string[]) {
  const cells = Array.from(row.children).filter((element) => element.localName === "tc");
  cells.forEach((cell, index) => setCellText(cell, values[index] ?? ""));
}

function updateConfirmationTable(doc: Document, data: LetterData) {
  const tables = Array.from(doc.getElementsByTagNameNS(WORD_NS, "tbl"));
  const table = tables.find((candidate) => textOf(candidate).includes("{{BUS_TYPE}}"));
  if (!table) throw new Error("Template konfirmasi tidak memiliki tabel rincian armada.");
  const rows = Array.from(table.getElementsByTagNameNS(WORD_NS, "tr"));
  const detail = rows.find((row) => textOf(row).includes("{{BUS_TYPE}}"));
  const ppnRow = rows.find((row) => textOf(row).includes("{{PPN_TOTAL}}"));
  const totalRow = rows.find((row) => textOf(row).includes("{{GRAND_TOTAL}}"));
  const wordsRow = rows.find((row) => textOf(row).includes("{{TERBILANG}}"));
  if (!detail || !ppnRow || !totalRow || !wordsRow) throw new Error("Struktur tabel konfirmasi template tidak lengkap.");

  const detailValues = (member: Member, index: number) => {
    const duration = member.duration || Math.max(1, Math.round((Date.parse(member.endDate) - Date.parse(member.startDate)) / (30 * 86400000)) + 1);
    const period = monthName[String(duration)] ?? `${duration} Bulan`;
    return [String(index + 1), member.busType ?? "Trans Jogja", placementName[member.placement] ?? member.placement,
      "1 Unit", period, rupiah(member.pricing?.basePrice), rupiah(member.pricing?.basePrice)];
  };
  setRowCells(detail, detailValues(data.members[0], 0));
  for (let index = 1; index < data.members.length; index++) {
    const clone = detail.cloneNode(true) as Element;
    setRowCells(clone, detailValues(data.members[index], index));
    table.insertBefore(clone, ppnRow);
  }

  const {ppn,total}=data;
  const ppnCells = Array.from(ppnRow.children).filter((element) => element.localName === "tc");
  const totalCells = Array.from(totalRow.children).filter((element) => element.localName === "tc");
  setCellText(ppnCells.at(-1)!, rupiah(ppn));
  setCellText(totalCells.at(-1)!, rupiah(total));
  const wordsCells = Array.from(wordsRow.children).filter((element) => element.localName === "tc");
  setCellText(wordsCells[0], `Terbilang: ${spellIndonesian(data.rounded_total)} Rupiah`);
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

function updateOfferTable(doc: Document, data: LetterData) {
  const table = Array.from(doc.getElementsByTagNameNS(WORD_NS, "tbl"))
    .find((candidate) => textOf(candidate).includes("{{SPACE_1}}"));
  if (!table) throw new Error("Template penawaran tidak memiliki tabel harga.");
  const rows = Array.from(table.getElementsByTagNameNS(WORD_NS, "tr"));
  const targets = ["Left Body", "Right Body", "Back Body", "Full Body"];
  const preferredMedia = data.members[0]?.pricing?.mediaBus ?? data.members[0]?.busType ?? "";
  const allEntries = data.pricing?.entries ?? [];
  let entries = allEntries.filter((entry) =>
    entry.mediaBus.trim().toLocaleLowerCase("id-ID") === preferredMedia.trim().toLocaleLowerCase("id-ID"),
  );
  // Media tak cocok (nama media snapshot vs pricelist berbeda): jangan
  // kosongkan seluruh tabel — pakai semua entri pricelist aktif.
  if (!entries.length) entries = allEntries;
  targets.forEach((space, index) => {
    // Pricelist menamai baris belakang "Full Back Body" sedangkan template
    // surat menyebutnya "Back Body" — samakan alias seperti computeSnapshot
    // di lib/branding.ts, kalau tidak baris Back Body selalu kosong.
    const aliases =
      space === "Back Body"
        ? ["back body", "full back body"]
        : [space.trim().toLocaleLowerCase("id-ID")];
    const entry = entries.find((item) => aliases.includes(item.spaceIklan.trim().toLocaleLowerCase("id-ID")));
    const price = (duration: number) => entry?.durations[String(duration)] ?? entry?.durations[`${duration}`];
    const row = rows.find((candidate) => textOf(candidate).includes(`{{SPACE_${index + 1}}}`));
    if (row) {
      const cells = Array.from(row.children).filter((element) => element.localName === "tc");
      setCellText(cells[0], String(index + 1));
      setCellText(cells[2], space);
      [1, 3, 6, 12].forEach((duration, tier) => setCellText(cells[tier + 3], rupiahNumber(price(duration))));
    }
  });
}

function fillCommonFields(doc: Document, data: LetterData) {
  for (const paragraph of Array.from(doc.getElementsByTagNameNS(WORD_NS, "p"))) {
    const text = textOf(paragraph);
    if (text.includes("{{COMPANY}}")) setParagraphText(paragraph, text.replaceAll("{{COMPANY}}", data.company));
    if (text.includes("{{MEDIA}}")) setParagraphText(paragraph, text.replaceAll("{{MEDIA}}", data.members[0]?.busType ?? "Bus Trans Jogja Medium"));
    if (text.includes("{{LETTER_DATE}}")) setParagraphText(paragraph, text.replaceAll("{{LETTER_DATE}}", data.letterDate));
  }
}

export async function downloadBrandingLetter(transactionId: string, kind: "penawaran" | "konfirmasi") {
  const response = await clientFetch(`/api/bookings/${encodeURIComponent(transactionId)}/surat?jenis=${kind}`);
  const data = await response.json() as LetterData | { error: string };
  if (!response.ok) throw new Error("error" in data ? data.error : "Data surat tidak dapat dimuat.");
  const letter = data as LetterData;
  const templateUrl = `/branding-letter-templates/${kind === "konfirmasi" ? "confirmation" : "offer"}.docx`;
  const templateResponse = await clientFetch(templateUrl, { cache: "no-store" });
  if (!templateResponse.ok) throw new Error("Template surat tidak ditemukan.");
  const blob=await editDocument(await templateResponse.arrayBuffer(),source=>{
    const xml=new DOMParser().parseFromString(source,"application/xml");
    if(xml.getElementsByTagName("parsererror").length)throw new Error("XML template surat tidak valid.");
    fillCommonFields(xml,letter);
    if(kind==="konfirmasi")updateConfirmationTable(xml,letter);else updateOfferTable(xml,letter);
    return new XMLSerializer().serializeToString(xml);
  });
  const safeReference = letter.reference?.replace(/[^a-zA-Z0-9_-]/g, "_") || transactionId;
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = `surat-${kind}-${safeReference}.docx`;
  link.click();
  URL.revokeObjectURL(link.href);
}

export default function BrandingLetterDownload({ transactionId, kind }: { transactionId: string; kind: "penawaran" | "konfirmasi" }) {
  const [loading, setLoading] = useState(false);
  const Icon = kind === "konfirmasi" ? FileText : ScrollText;
  const label = kind === "konfirmasi" ? "Konfirmasi" : "Penawaran";
  return <button className="btn ghost small" type="button" disabled={loading}
    title={`Unduh surat ${label.toLowerCase()} dari template PT AMI untuk seluruh referensi`}
    onClick={async () => {
      setLoading(true);
      try { await downloadBrandingLetter(transactionId, kind); }
      catch (error) { window.alert(error instanceof Error ? error.message : "Surat gagal dibuat."); }
      finally { setLoading(false); }
    }}>
    <Icon size={13} /> {loading ? "Menyiapkan…" : label}
  </button>;
}
