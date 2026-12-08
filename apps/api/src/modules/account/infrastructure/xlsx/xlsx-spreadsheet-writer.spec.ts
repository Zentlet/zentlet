import { describe, expect, it } from 'vitest';

import type { Workbook } from '../../domain/workbook';
import { readZipEntries, zipEntryOf } from '../../testing/read-zip-entries';
import { XlsxSpreadsheetWriter } from './xlsx-spreadsheet-writer';

const WORKBOOK: Workbook = [
  {
    name: 'Movimientos',
    columnWidths: [12, 40],
    frozenRowCount: 1,
    rows: [
      [
        { kind: 'text', value: 'Fecha', bold: true },
        { kind: 'text', value: 'Monto', bold: true },
      ],
      [
        { kind: 'date', value: new Date('2026-11-20T00:00:00.000Z'), format: 'dd/mm/yyyy' },
        { kind: 'number', value: 42.5, format: '#,##0.00' },
      ],
      [null, { kind: 'text', value: 'Café & <té> "x"\u0007', bold: false }],
    ],
  },
  {
    name: 'Categorías',
    columnWidths: [24],
    frozenRowCount: 1,
    rows: [[{ kind: 'number', value: 3, format: null }]],
  },
];

describe('XlsxSpreadsheetWriter', () => {
  it('packs a valid zip with every part a spreadsheet needs', async () => {
    const entries = readZipEntries(await new XlsxSpreadsheetWriter().write(WORKBOOK));

    expect([...entries.keys()].sort()).toEqual([
      '[Content_Types].xml',
      '_rels/.rels',
      'xl/_rels/workbook.xml.rels',
      'xl/styles.xml',
      'xl/workbook.xml',
      'xl/worksheets/sheet1.xml',
      'xl/worksheets/sheet2.xml',
    ]);
    expect(zipEntryOf(entries, '[Content_Types].xml')).toContain('/xl/worksheets/sheet2.xml');
  });

  it('names the sheets in order', async () => {
    const entries = readZipEntries(await new XlsxSpreadsheetWriter().write(WORKBOOK));

    const workbookXml = zipEntryOf(entries, 'xl/workbook.xml');
    expect(workbookXml).toContain('<sheet name="Movimientos" sheetId="1" r:id="rId1"/>');
    expect(workbookXml).toContain('<sheet name="Categorías" sheetId="2" r:id="rId2"/>');
  });

  it('freezes the header row and sizes the columns', async () => {
    const entries = readZipEntries(await new XlsxSpreadsheetWriter().write(WORKBOOK));

    const sheetXml = zipEntryOf(entries, 'xl/worksheets/sheet1.xml');
    expect(sheetXml).toContain('<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>');
    expect(sheetXml).toContain('<col min="1" max="1" width="12" customWidth="1"/>');
    expect(sheetXml).toContain('<col min="2" max="2" width="40" customWidth="1"/>');
  });

  it('writes escaped text without control characters, dates as day serials, numbers and skips empty cells', async () => {
    const entries = readZipEntries(await new XlsxSpreadsheetWriter().write(WORKBOOK));

    const sheetXml = zipEntryOf(entries, 'xl/worksheets/sheet1.xml');
    const stylesXml = zipEntryOf(entries, 'xl/styles.xml');
    expect(sheetXml).toMatch(/<c r="A1" t="inlineStr" s="(\d+)"><is><t xml:space="preserve">Fecha<\/t><\/is><\/c>/);
    expect(sheetXml).toMatch(/<c r="A2" s="\d+"><v>46346<\/v><\/c>/);
    expect(sheetXml).toMatch(/<c r="B2" s="\d+"><v>42.5<\/v><\/c>/);
    expect(sheetXml).not.toContain('r="A3"');
    expect(sheetXml).toContain('Café &amp; &lt;té&gt; &quot;x&quot;</t>');
    expect(stylesXml).toContain('formatCode="dd/mm/yyyy"');
    expect(stylesXml).toContain('formatCode="#,##0.00"');
    expect(stylesXml).toContain('<font><b/><sz val="11"/><name val="Calibri"/></font>');
  });
});
