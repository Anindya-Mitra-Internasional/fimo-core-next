const utf8 = new TextEncoder();

function escapeXml(value: string): string {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&apos;");
}

type ZipFile = { name: string; data: Uint8Array };

function crc32(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of data) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function zip(files: ZipFile[]): Uint8Array {
  const encoder = new TextEncoder();
  const local: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  const put16 = (view: DataView, at: number, value: number) => view.setUint16(at, value, true);
  const put32 = (view: DataView, at: number, value: number) => view.setUint32(at, value >>> 0, true);
  for (const file of files) {
    const name = encoder.encode(file.name);
    const checksum = crc32(file.data);
    const header = new Uint8Array(30 + name.length);
    const hv = new DataView(header.buffer);
    put32(hv, 0, 0x04034b50); put16(hv, 4, 20); put16(hv, 6, 0x0800); put16(hv, 8, 0);
    put32(hv, 14, checksum); put32(hv, 18, file.data.length); put32(hv, 22, file.data.length);
    put16(hv, 26, name.length); header.set(name, 30);
    local.push(header, file.data);

    const c = new Uint8Array(46 + name.length);
    const cv = new DataView(c.buffer);
    put32(cv, 0, 0x02014b50); put16(cv, 4, 20); put16(cv, 6, 20); put16(cv, 8, 0x0800); put16(cv, 10, 0);
    put32(cv, 16, checksum); put32(cv, 20, file.data.length); put32(cv, 24, file.data.length);
    put16(cv, 28, name.length); put32(cv, 38, 0); put32(cv, 42, offset); c.set(name, 46);
    central.push(c);
    offset += header.length + file.data.length;
  }
  const centralOffset = offset;
  const centralSize = central.reduce((n, x) => n + x.length, 0);
  const end = new Uint8Array(22);
  const ev = new DataView(end.buffer);
  put32(ev, 0, 0x06054b50); put16(ev, 8, files.length); put16(ev, 10, files.length);
  put32(ev, 12, centralSize); put32(ev, 16, centralOffset);
  const result = new Uint8Array(offset + centralSize + end.length);
  let cursor = 0;
  for (const part of [...local, ...central, end]) { result.set(part, cursor); cursor += part.length; }
  return result;
}

function columnName(index: number): string {
  let n = index + 1;
  let result = "";
  while (n > 0) { const r = (n - 1) % 26; result = String.fromCharCode(65 + r) + result; n = Math.floor((n - 1) / 26); }
  return result;
}

export function buildReportXlsx(options: {
  title: string;
  subtitle?: string;
  headers: string[];
  rows: string[][];
  totalRow?: string[];
}): Uint8Array {
  const lastCol = columnName(Math.max(0, options.headers.length - 1));
  const sheetRows: { cells: string[]; style: number }[] = [
    { cells: ["FIMO — Fleet Integrated Management & Operations · PT Anindya Mitra Internasional"], style: 1 },
    { cells: [options.title], style: 2 },
    ...(options.subtitle ? [{ cells: [options.subtitle], style: 3 }] : []),
    { cells: options.headers, style: 4 },
    ...options.rows.map((cells, i) => ({ cells, style: i % 2 ? 5 : 0 })),
    ...(options.totalRow ? [{ cells: options.totalRow, style: 6 }] : []),
  ];
  const xmlRows = sheetRows.map((row, ri) => {
    const rowNo = ri + 1;
    const cells = row.cells.map((value, ci) => `<c r="${columnName(ci)}${rowNo}" s="${row.style}" t="inlineStr"><is><t xml:space="preserve">${escapeXml(String(value ?? ""))}</t></is></c>`).join("");
    return `<row r="${rowNo}">${cells}</row>`;
  }).join("");
  const mergeRows = options.subtitle ? [1, 2, 3] : [1, 2];
  const merges = `<mergeCells count="${mergeRows.length}">${mergeRows.map((row) => `<mergeCell ref="A${row}:${lastCol}${row}"/>`).join("")}</mergeCells>`;
  const sheet = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="${options.subtitle ? 4 : 3}" topLeftCell="A${options.subtitle ? 5 : 4}" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="18"/><cols>${options.headers.map((_, i) => `<col min="${i + 1}" max="${i + 1}" width="${i === 0 ? 9 : 22}" customWidth="1"/>`).join("")}</cols><sheetData>${xmlRows}</sheetData>${merges}<autoFilter ref="A${options.subtitle ? 4 : 3}:${lastCol}${sheetRows.length - (options.totalRow ? 1 : 0)}"/></worksheet>`;
  const styles = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="3"><font><sz val="10"/><name val="Arial"/></font><font><b/><color rgb="FFFFFFFF"/><sz val="10"/><name val="Arial"/></font><font><b/><color rgb="FF0E4A31"/><sz val="16"/><name val="Arial"/></font></fonts><fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF0E4A31"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFF2F7F3"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="2"><border/><border><bottom style="thin"><color rgb="FFD3DDD5"/></bottom></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="7"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFill="1"/><xf numFmtId="0" fontId="0" fillId="3" borderId="1" xfId="0" applyFill="1"/><xf numFmtId="0" fontId="1" fillId="3" borderId="1" xfId="0" applyFill="1"/></cellXfs></styleSheet>`;
  const files: ZipFile[] = [
    { name: "[Content_Types].xml", data: utf8.encode(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`) },
    { name: "_rels/.rels", data: utf8.encode(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`) },
    { name: "xl/workbook.xml", data: utf8.encode(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Laporan FIMO" sheetId="1" r:id="rId1"/></sheets></workbook>`) },
    { name: "xl/_rels/workbook.xml.rels", data: utf8.encode(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`) },
    { name: "xl/styles.xml", data: utf8.encode(styles) },
    { name: "xl/worksheets/sheet1.xml", data: utf8.encode(sheet) },
  ];
  return zip(files);
}
