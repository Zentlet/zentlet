import { Injectable } from '@nestjs/common';

import { SpreadsheetWriter } from '../../domain/spreadsheet-writer.port';
import type { Workbook, WorkbookCell, WorkbookSheet } from '../../domain/workbook';
import { createZipArchive } from './zip-archive';

const XML_DECLARATION = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const SPREADSHEET_NAMESPACE = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const RELATIONSHIPS_NAMESPACE = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const PACKAGE_RELATIONSHIPS_NAMESPACE = 'http://schemas.openxmlformats.org/package/2006/relationships';
const CONTENT_TYPES_NAMESPACE = 'http://schemas.openxmlformats.org/package/2006/content-types';
const WORKSHEET_CONTENT_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml';
const FIRST_CUSTOM_NUMBER_FORMAT_ID = 164;
const GENERAL_NUMBER_FORMAT_ID = 0;
const DEFAULT_STYLE_INDEX = 0;
const MILLISECONDS_PER_DAY = 86_400_000;
const EXCEL_SERIAL_OF_UNIX_EPOCH = 25_569;
const TAB_CODE_POINT = 0x09;
const LINE_FEED_CODE_POINT = 0x0a;
const CARRIAGE_RETURN_CODE_POINT = 0x0d;
const FIRST_PRINTABLE_CODE_POINT = 0x20;
const NON_CHARACTER_CODE_POINTS = new Set([0xfffe, 0xffff]);
const ALPHABET_LENGTH = 26;
const LETTER_A_CODE = 65;

type CellStyle = { bold: boolean; numberFormat: string | null };

function isAllowedInXml(character: string): boolean {
  const codePoint = character.codePointAt(0) ?? 0;
  if (codePoint === TAB_CODE_POINT || codePoint === LINE_FEED_CODE_POINT || codePoint === CARRIAGE_RETURN_CODE_POINT) {
    return true;
  }
  return codePoint >= FIRST_PRINTABLE_CODE_POINT && !NON_CHARACTER_CODE_POINTS.has(codePoint);
}

function escapeXml(value: string): string {
  return Array.from(value)
    .filter(isAllowedInXml)
    .join('')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function columnLetters(columnIndex: number): string {
  let remaining = columnIndex + 1;
  let letters = '';
  while (remaining > 0) {
    const letterOffset = (remaining - 1) % ALPHABET_LENGTH;
    letters = String.fromCharCode(LETTER_A_CODE + letterOffset) + letters;
    remaining = Math.floor((remaining - 1) / ALPHABET_LENGTH);
  }
  return letters;
}

function excelSerialOf(date: Date): number {
  return date.getTime() / MILLISECONDS_PER_DAY + EXCEL_SERIAL_OF_UNIX_EPOCH;
}

function styleOf(cell: WorkbookCell): CellStyle {
  if (cell.kind === 'text') {
    return { bold: cell.bold, numberFormat: null };
  }
  return { bold: false, numberFormat: cell.format };
}

class CellStyleCatalog {
  private readonly styleIndexByKey = new Map<string, number>();
  private readonly styles: CellStyle[] = [{ bold: false, numberFormat: null }];
  private readonly numberFormatIds = new Map<string, number>();

  indexOf(style: CellStyle): number {
    if (!style.bold && style.numberFormat === null) {
      return DEFAULT_STYLE_INDEX;
    }
    const key = `${style.bold}|${style.numberFormat ?? ''}`;
    const known = this.styleIndexByKey.get(key);
    if (known !== undefined) {
      return known;
    }
    if (style.numberFormat !== null && !this.numberFormatIds.has(style.numberFormat)) {
      this.numberFormatIds.set(style.numberFormat, FIRST_CUSTOM_NUMBER_FORMAT_ID + this.numberFormatIds.size);
    }
    this.styles.push(style);
    const index = this.styles.length - 1;
    this.styleIndexByKey.set(key, index);
    return index;
  }

  toXml(): string {
    const numberFormats = [...this.numberFormatIds]
      .map(([formatCode, id]) => `<numFmt numFmtId="${id}" formatCode="${escapeXml(formatCode)}"/>`)
      .join('');
    const cellFormats = this.styles
      .map(({ bold, numberFormat }) => {
        const numberFormatId = numberFormat === null ? GENERAL_NUMBER_FORMAT_ID : this.numberFormatIds.get(numberFormat);
        const fontId = bold ? 1 : 0;
        return `<xf numFmtId="${numberFormatId}" fontId="${fontId}" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1"/>`;
      })
      .join('');
    return [
      XML_DECLARATION,
      `<styleSheet xmlns="${SPREADSHEET_NAMESPACE}">`,
      numberFormats ? `<numFmts count="${this.numberFormatIds.size}">${numberFormats}</numFmts>` : '',
      '<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>',
      '<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>',
      '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>',
      '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>',
      `<cellXfs count="${this.styles.length}">${cellFormats}</cellXfs>`,
      '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>',
      '</styleSheet>',
    ].join('');
  }
}

function cellXml(cell: WorkbookCell, reference: string, styles: CellStyleCatalog): string {
  const styleIndex = styles.indexOf(styleOf(cell));
  const styleAttribute = styleIndex === DEFAULT_STYLE_INDEX ? '' : ` s="${styleIndex}"`;
  if (cell.kind === 'text') {
    return `<c r="${reference}" t="inlineStr"${styleAttribute}><is><t xml:space="preserve">${escapeXml(cell.value)}</t></is></c>`;
  }
  const numericValue = cell.kind === 'date' ? excelSerialOf(cell.value) : cell.value;
  return `<c r="${reference}"${styleAttribute}><v>${numericValue}</v></c>`;
}

function frozenRowsPaneXml(frozenRowCount: number): string {
  if (frozenRowCount <= 0) {
    return '';
  }
  return `<pane ySplit="${frozenRowCount}" topLeftCell="A${frozenRowCount + 1}" activePane="bottomLeft" state="frozen"/>`;
}

function worksheetXml(sheet: WorkbookSheet, styles: CellStyleCatalog): string {
  const columns = sheet.columnWidths
    .map((width, index) => `<col min="${index + 1}" max="${index + 1}" width="${width}" customWidth="1"/>`)
    .join('');
  const rows = sheet.rows
    .map((row, rowIndex) => {
      const rowNumber = rowIndex + 1;
      const cells = row
        .map((cell, columnIndex) => (cell ? cellXml(cell, `${columnLetters(columnIndex)}${rowNumber}`, styles) : ''))
        .join('');
      return `<row r="${rowNumber}">${cells}</row>`;
    })
    .join('');
  return [
    XML_DECLARATION,
    `<worksheet xmlns="${SPREADSHEET_NAMESPACE}">`,
    `<sheetViews><sheetView workbookViewId="0">${frozenRowsPaneXml(sheet.frozenRowCount)}</sheetView></sheetViews>`,
    columns ? `<cols>${columns}</cols>` : '',
    `<sheetData>${rows}</sheetData>`,
    '</worksheet>',
  ].join('');
}

function workbookXml(workbook: Workbook): string {
  const sheets = workbook
    .map((sheet, index) => `<sheet name="${escapeXml(sheet.name)}" sheetId="${index + 1}" r:id="rId${index + 1}"/>`)
    .join('');
  return `${XML_DECLARATION}<workbook xmlns="${SPREADSHEET_NAMESPACE}" xmlns:r="${RELATIONSHIPS_NAMESPACE}"><sheets>${sheets}</sheets></workbook>`;
}

function workbookRelationshipsXml(sheetCount: number): string {
  const sheetRelationships = Array.from(
    { length: sheetCount },
    (_, index) =>
      `<Relationship Id="rId${index + 1}" Type="${RELATIONSHIPS_NAMESPACE}/worksheet" Target="worksheets/sheet${index + 1}.xml"/>`,
  ).join('');
  const stylesRelationship = `<Relationship Id="rId${sheetCount + 1}" Type="${RELATIONSHIPS_NAMESPACE}/styles" Target="styles.xml"/>`;
  return `${XML_DECLARATION}<Relationships xmlns="${PACKAGE_RELATIONSHIPS_NAMESPACE}">${sheetRelationships}${stylesRelationship}</Relationships>`;
}

function packageRelationshipsXml(): string {
  return `${XML_DECLARATION}<Relationships xmlns="${PACKAGE_RELATIONSHIPS_NAMESPACE}"><Relationship Id="rId1" Type="${RELATIONSHIPS_NAMESPACE}/officeDocument" Target="xl/workbook.xml"/></Relationships>`;
}

function contentTypesXml(sheetCount: number): string {
  const worksheetOverrides = Array.from(
    { length: sheetCount },
    (_, index) => `<Override PartName="/xl/worksheets/sheet${index + 1}.xml" ContentType="${WORKSHEET_CONTENT_TYPE}"/>`,
  ).join('');
  return [
    XML_DECLARATION,
    `<Types xmlns="${CONTENT_TYPES_NAMESPACE}">`,
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>',
    '<Default Extension="xml" ContentType="application/xml"/>',
    '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>',
    '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>',
    worksheetOverrides,
    '</Types>',
  ].join('');
}

@Injectable()
export class XlsxSpreadsheetWriter extends SpreadsheetWriter {
  write(workbook: Workbook): Promise<Uint8Array> {
    const styles = new CellStyleCatalog();
    const worksheetEntries = workbook.map((sheet, index) => ({
      path: `xl/worksheets/sheet${index + 1}.xml`,
      content: worksheetXml(sheet, styles),
    }));
    const archive = createZipArchive([
      { path: '[Content_Types].xml', content: contentTypesXml(workbook.length) },
      { path: '_rels/.rels', content: packageRelationshipsXml() },
      { path: 'xl/workbook.xml', content: workbookXml(workbook) },
      { path: 'xl/_rels/workbook.xml.rels', content: workbookRelationshipsXml(workbook.length) },
      { path: 'xl/styles.xml', content: styles.toXml() },
      ...worksheetEntries,
    ]);
    return Promise.resolve(new Uint8Array(archive));
  }
}
