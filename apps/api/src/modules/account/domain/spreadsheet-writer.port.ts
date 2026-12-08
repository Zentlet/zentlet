import type { Workbook } from './workbook';

export abstract class SpreadsheetWriter {
  abstract write(workbook: Workbook): Promise<Uint8Array>;
}
