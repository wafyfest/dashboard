import { Item, Stage, Schedule } from '../types/fest';
import {
  SchedulePdfFilterOptions,
  prepareScheduleRows,
  formatScheduleFilterSummary
} from './schedulePdf';
import { createZipArchive } from './zipExport';
import { formatIstDisplay } from './istDate';
import { getFilenameTimestamp } from './csvExport';

export interface ExportScheduleExcelOptions {
  items: Item[];
  stages: Stage[];
  schedules: Schedule[];
  filters?: SchedulePdfFilterOptions;
  festTitle?: string;
  filename?: string;
}

interface SheetColumnDef {
  header: string;
  width: number;
  align?: 'left' | 'center';
}

interface WorksheetSpec {
  name: string;
  title: string;
  subtitle: string;
  columns: SheetColumnDef[];
  rows: (string | number)[][];
}

function escapeXml(value: unknown): string {
  const cleaned = String(value ?? '').replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '');
  return cleaned
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function colIndexToLetter(idx: number): string {
  let n = idx + 1;
  let result = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    result = String.fromCharCode(65 + rem) + result;
    n = Math.floor((n - 1) / 26);
  }
  return result;
}

function buildCellXml(
  colIdx: number,
  rowNumber: number,
  value: string | number,
  styleIndex: number
): string {
  const ref = `${colIndexToLetter(colIdx)}${rowNumber}`;
  if (typeof value === 'number' && Number.isFinite(value)) {
    return `<c r="${ref}" s="${styleIndex}" t="n"><v>${value}</v></c>`;
  }
  return `<c r="${ref}" s="${styleIndex}" t="inlineStr"><is><t xml:space="preserve">${escapeXml(value)}</t></is></c>`;
}

function buildWorksheetXml(spec: WorksheetSpec): string {
  const totalCols = spec.columns.length;
  const lastColLetter = colIndexToLetter(Math.max(0, totalCols - 1));
  const totalRows = 4 + spec.rows.length;

  const colsXml = spec.columns
    .map(
      (col, idx) =>
        `<col min="${idx + 1}" max="${idx + 1}" width="${col.width}" customWidth="1"/>`
    )
    .join('');

  const sheetRowsXml: string[] = [];

  // Row 1: Title Banner
  sheetRowsXml.push(
    `<row r="1" ht="24" customHeight="1">${buildCellXml(0, 1, spec.title, 2)}</row>`
  );

  // Row 2: Filter Metadata Subtitle
  sheetRowsXml.push(
    `<row r="2" ht="18" customHeight="1">${buildCellXml(0, 2, spec.subtitle, 3)}</row>`
  );

  // Row 4: Table Column Headers
  const headerCells = spec.columns
    .map((col, cIdx) => {
      const styleIdx = col.align === 'center' ? 1 : 6;
      return buildCellXml(cIdx, 4, col.header, styleIdx);
    })
    .join('');
  sheetRowsXml.push(`<row r="4" ht="22" customHeight="1">${headerCells}</row>`);

  // Rows 5+: Data Rows
  spec.rows.forEach((rowVals, rIdx) => {
    const excelRowNum = 5 + rIdx;
    const isAlt = rIdx % 2 === 1;
    const cellsXml = rowVals
      .map((val, cIdx) => {
        const align = spec.columns[cIdx]?.align || 'left';
        const styleIdx = align === 'center' ? (isAlt ? 7 : 8) : (isAlt ? 5 : 4);
        return buildCellXml(cIdx, excelRowNum, val, styleIdx);
      })
      .join('');
    sheetRowsXml.push(`<row r="${excelRowNum}" ht="20" customHeight="1">${cellsXml}</row>`);
  });

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <dimension ref="A1:${lastColLetter}${totalRows}"/>
  <sheetViews>
    <sheetView workbookViewId="0">
      <pane ySplit="4" topLeftCell="A5" activePane="bottomLeft" state="frozen"/>
    </sheetView>
  </sheetViews>
  <sheetFormatPr defaultRowHeight="18"/>
  <cols>${colsXml}</cols>
  <sheetData>${sheetRowsXml.join('')}</sheetData>
  <mergeCells count="2">
    <mergeCell ref="A1:${lastColLetter}1"/>
    <mergeCell ref="A2:${lastColLetter}2"/>
  </mergeCells>
</worksheet>`;
}

function buildStylesXml(): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="4">
    <font><sz val="10"/><color rgb="FF0F172A"/><name val="Calibri"/></font>
    <font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
    <font><b/><sz val="13"/><color rgb="FF111827"/><name val="Calibri"/></font>
    <font><sz val="9"/><color rgb="FF475569"/><name val="Calibri"/></font>
  </fonts>
  <fills count="4">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF272D3B"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFF8FAFC"/></patternFill></fill>
  </fills>
  <borders count="2">
    <border><left/><right/><top/><bottom/><diagonal/></border>
    <border>
      <left style="thin"><color rgb="FFE2E8F0"/></left>
      <right style="thin"><color rgb="FFE2E8F0"/></right>
      <top style="thin"><color rgb="FFE2E8F0"/></top>
      <bottom style="thin"><color rgb="FFE2E8F0"/></bottom>
      <diagonal/>
    </border>
  </borders>
  <cellStyleXfs count="1">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0"/>
  </cellStyleXfs>
  <cellXfs count="9">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>
    <xf numFmtId="0" fontId="3" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="0" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>
    <xf numFmtId="0" fontId="0" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
  </cellXfs>
</styleSheet>`;
}

/**
 * Builds a genuine OOXML .xlsx spreadsheet buffer containing the filtered schedule.
 */
export function buildScheduleXlsxBytes({
  items,
  stages,
  schedules,
  filters = {},
  festTitle = "Wafy Wafiyya / State Arts Fest'2026"
}: ExportScheduleExcelOptions): Uint8Array {
  const rows = prepareScheduleRows({ items, stages, schedules, filters });
  const filterSummary = formatScheduleFilterSummary(filters);
  const exportedAt = formatIstDisplay(new Date());
  const draftPrefix = filters.includeDraftWatermark ? '[DRAFT] ' : '';

  const titleLine = `${draftPrefix}${festTitle} — Official Schedule Timetable`;
  const subtitleLine = `Filters: ${filterSummary} | Total: ${rows.length} Events | Exported: ${exportedAt}`;

  const sheet1: WorksheetSpec = {
    name: 'Schedule',
    title: titleLine,
    subtitle: subtitleLine,
    columns: [
      { header: '#', width: 7, align: 'center' },
      { header: 'CODE', width: 14, align: 'center' },
      { header: 'COMPETITION EVENT', width: 46, align: 'left' },
      { header: 'DATE', width: 18, align: 'center' },
      { header: 'TIMING', width: 24, align: 'center' }
    ],
    rows: rows.map(r => [r.index, r.itemCode, r.eventName, r.dateStr, r.timeStr])
  };

  const sheet2: WorksheetSpec = {
    name: 'Full Details',
    title: titleLine,
    subtitle: subtitleLine,
    columns: [
      { header: '#', width: 7, align: 'center' },
      { header: 'CODE', width: 14, align: 'center' },
      { header: 'COMPETITION EVENT', width: 42, align: 'left' },
      { header: 'PHASE', width: 20, align: 'left' },
      { header: 'CATEGORY', width: 20, align: 'left' },
      { header: 'TYPE & MODE', width: 22, align: 'center' },
      { header: 'STAGE / VENUE', width: 28, align: 'left' },
      { header: 'DATE', width: 18, align: 'center' },
      { header: 'TIMING', width: 24, align: 'center' },
      { header: 'STATUS', width: 15, align: 'center' }
    ],
    rows: rows.map(r => [
      r.index,
      r.itemCode,
      r.eventName,
      r.phase,
      r.category,
      r.typeAndMode,
      r.stageName,
      r.dateStr,
      r.timeStr,
      r.status
    ])
  };

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
</Types>`;

  const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

  const workbookXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    <sheet name="${escapeXml(sheet1.name)}" sheetId="1" r:id="rId1"/>
    <sheet name="${escapeXml(sheet2.name)}" sheetId="2" r:id="rId2"/>
  </sheets>
</workbook>`;

  const workbookRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/>
  <Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

  return createZipArchive([
    { name: '[Content_Types].xml', content: contentTypesXml },
    { name: '_rels/.rels', content: rootRelsXml },
    { name: 'xl/workbook.xml', content: workbookXml },
    { name: 'xl/_rels/workbook.xml.rels', content: workbookRelsXml },
    { name: 'xl/styles.xml', content: buildStylesXml() },
    { name: 'xl/worksheets/sheet1.xml', content: buildWorksheetXml(sheet1) },
    { name: 'xl/worksheets/sheet2.xml', content: buildWorksheetXml(sheet2) }
  ]);
}

/**
 * Generates and downloads the filtered festival schedule as an Excel (.xlsx) workbook.
 */
export function downloadScheduleExcel(options: ExportScheduleExcelOptions): void {
  if (typeof window === 'undefined') return;

  const bytes = buildScheduleXlsxBytes(options);
  const blob = new Blob([bytes.buffer as ArrayBuffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');

  const rawName = options.filename || `Wafy_Fest_Schedule_${getFilenameTimestamp()}.xlsx`;
  const finalName = rawName.endsWith('.xlsx') ? rawName : `${rawName}.xlsx`;

  link.setAttribute('href', url);
  link.setAttribute('download', finalName);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
