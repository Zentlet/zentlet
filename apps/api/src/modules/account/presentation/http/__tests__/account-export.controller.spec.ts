import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Logger } from '../../../../../shared/infrastructure/logger/logger';
import { type RateLimitResult, RateLimitService } from '../../../../../shared/infrastructure/rate-limit/rate-limit.service';
import { buildHttpTestApp, type HttpTestApp } from '../../../../../shared/testing/http-test-app';
import { ExportAccountUseCase } from '../../../application/use-cases/export-account/export-account.use-case';
import type { ExportedCategory, ExportedTransaction } from '../../../domain/account-export';
import { AccountExportRepository } from '../../../domain/account-export.repository';
import { SpreadsheetWriter } from '../../../domain/spreadsheet-writer.port';
import { InMemoryAccountExportRepository } from '../../../infrastructure/in-memory-account-export.repository';
import { XlsxSpreadsheetWriter } from '../../../infrastructure/xlsx/xlsx-spreadsheet-writer';
import { readZipEntries, zipEntryOf } from '../../../testing/read-zip-entries';
import { AccountExportController } from '../account-export.controller';
import { AccountExportRateLimitGuard } from '../account-export-rate-limit.guard';

const USER_ID = 'user-1';
const OTHER_USER_ID = 'user-2';
const XLSX_CONTENT_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const EXPORTS_PER_MINUTE = 5;

type Agent = Awaited<ReturnType<HttpTestApp['signedInAs']>>;
type RateLimitHit = { key: string; limit: number; windowMs: number };

class CountingRateLimitService {
  readonly hits: RateLimitHit[] = [];
  private readonly countsByKey = new Map<string, number>();

  hit(key: string, limit: number, windowMs: number): Promise<RateLimitResult> {
    this.hits.push({ key, limit, windowMs });
    const count = (this.countsByKey.get(key) ?? 0) + 1;
    this.countsByKey.set(key, count);
    return Promise.resolve({ allowed: count <= limit, count });
  }
}

class SilentLogger extends Logger {
  debug(): void {}
  info(): void {}
  warn(): void {}
  error(): void {}
}

function transaction(description: string): ExportedTransaction {
  return {
    transactionDate: new Date('2026-11-20T00:00:00.000Z'),
    type: 'expense',
    amount: 42.5,
    description,
    reference: null,
    categoryName: 'Food',
  };
}

function category(name: string): ExportedCategory {
  return {
    name,
    icon: 'utensils',
    color: '#ff0000',
    description: null,
    createdAt: new Date('2026-01-10T12:00:00.000Z'),
    transactionCount: 1,
    privateListBudget: null,
  };
}

function exportOf(agent: Agent, query = '') {
  return agent.get(`/api/account/export${query}`).responseType('blob');
}

describe('AccountExportController', () => {
  let testApp: HttpTestApp;
  let accountExportRepository: InMemoryAccountExportRepository;
  let rateLimitService: CountingRateLimitService;

  beforeEach(async () => {
    accountExportRepository = new InMemoryAccountExportRepository();
    rateLimitService = new CountingRateLimitService();
    testApp = await buildHttpTestApp({
      controllers: [AccountExportController],
      providers: [
        ExportAccountUseCase,
        AccountExportRateLimitGuard,
        { provide: AccountExportRepository, useValue: accountExportRepository },
        { provide: SpreadsheetWriter, useClass: XlsxSpreadsheetWriter },
        { provide: RateLimitService, useValue: rateLimitService },
        { provide: Logger, useClass: SilentLogger },
      ],
    });
  });

  afterEach(async () => {
    vi.useRealTimers();
    await testApp.app.close();
  });

  it('downloads the spreadsheet as an attachment named after the day, never cached', async () => {
    const agent = await testApp.signedInAs(USER_ID);
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-07T15:00:00.000Z'));

    const response = await exportOf(agent).expect(200);

    expect(response.headers['content-type']).toBe(XLSX_CONTENT_TYPE);
    expect(response.headers['content-disposition']).toBe('attachment; filename="zentlet-2026-12-07.xlsx"');
    expect(response.headers['cache-control']).toBe('no-store');
    expect(readZipEntries(response.body as Buffer).has('xl/workbook.xml')).toBe(true);
  });

  it('exports only the transactions and categories of the signed-in user', async () => {
    accountExportRepository.seedTransaction(USER_ID, transaction('My lunch'));
    accountExportRepository.seedCategory(USER_ID, category('My category'));
    accountExportRepository.seedTransaction(OTHER_USER_ID, transaction('Their lunch'));
    accountExportRepository.seedCategory(OTHER_USER_ID, category('Their category'));
    const agent = await testApp.signedInAs(USER_ID);

    const response = await exportOf(agent).expect(200);

    const entries = readZipEntries(response.body as Buffer);
    const transactionsSheet = zipEntryOf(entries, 'xl/worksheets/sheet1.xml');
    const categoriesSheet = zipEntryOf(entries, 'xl/worksheets/sheet2.xml');
    expect(transactionsSheet).toContain('My lunch');
    expect(transactionsSheet).not.toContain('Their lunch');
    expect(categoriesSheet).toContain('My category');
    expect(categoriesSheet).not.toContain('Their category');
  });

  it('labels the workbook in Spanish by default', async () => {
    const agent = await testApp.signedInAs(USER_ID);

    const response = await exportOf(agent, '?locale=fr').expect(200);

    const workbookXml = zipEntryOf(readZipEntries(response.body as Buffer), 'xl/workbook.xml');
    expect(workbookXml).toContain('name="Movimientos"');
    expect(workbookXml).toContain('name="Categorías"');
  });

  it('labels the workbook in the requested locale with the currency in the amount header', async () => {
    const agent = await testApp.signedInAs(USER_ID);

    const response = await exportOf(agent, '?locale=en&currency=%20USD%20').expect(200);

    const entries = readZipEntries(response.body as Buffer);
    expect(zipEntryOf(entries, 'xl/workbook.xml')).toContain('name="Transactions"');
    expect(zipEntryOf(entries, 'xl/worksheets/sheet1.xml')).toContain('>Amount (USD)<');
  });

  it('keeps the last currency when it is repeated and cuts it to four characters', async () => {
    const agent = await testApp.signedInAs(USER_ID);

    const response = await exportOf(agent, '?currency=EUR&currency=SOLES').expect(200);

    const transactionsSheet = zipEntryOf(readZipEntries(response.body as Buffer), 'xl/worksheets/sheet1.xml');
    expect(transactionsSheet).toContain('>Monto (SOLE)<');
  });

  it('rejects a request without a session with 401', async () => {
    await request(testApp.app.getHttpServer()).get('/api/account/export').expect(401);
  });

  it('answers 429 with Retry-After once the user exported five times in a minute', async () => {
    const agent = await testApp.signedInAs(USER_ID);
    for (let attempt = 0; attempt < EXPORTS_PER_MINUTE; attempt += 1) {
      await exportOf(agent).expect(200);
    }

    const response = await agent.get('/api/account/export').expect(429);

    expect(response.headers['retry-after']).toBe('60');
    expect(response.body).toEqual({ message: 'Too many exports, try again in a minute' });
    expect(rateLimitService.hits.at(-1)).toEqual({ key: `export:${USER_ID}`, limit: 5, windowMs: 60_000 });
  });

  it('counts the export limit per user', async () => {
    const agent = await testApp.signedInAs(USER_ID);
    const otherAgent = await testApp.signedInAs(OTHER_USER_ID);
    for (let attempt = 0; attempt < EXPORTS_PER_MINUTE; attempt += 1) {
      await exportOf(agent).expect(200);
    }

    await exportOf(otherAgent).expect(200);
  });
});
