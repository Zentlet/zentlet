import type { ExportLocale } from '../../workbook/account-workbook-labels';

export type ExportAccountInput = {
  userId: string;
  locale: ExportLocale;
  currency: string | undefined;
};
