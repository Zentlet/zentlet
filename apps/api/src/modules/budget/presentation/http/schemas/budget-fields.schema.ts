import { z } from 'zod';

const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const MIN_YEAR = 1900;
const MAX_YEAR = 2100;
const CENT = 0.01;
const MAX_AMOUNT = 9_999_999_999;

function isCalendarDate(value: string): boolean {
  const date = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime())) {
    return false;
  }
  const year = date.getUTCFullYear();
  return date.toISOString().startsWith(value) && year >= MIN_YEAR && year <= MAX_YEAR;
}

export const isoDateField = z
  .string()
  .regex(ISO_DATE_PATTERN, 'Formato YYYY-MM-DD')
  .refine(isCalendarDate, 'Fecha inexistente');

export const amountField = z.number().positive().multipleOf(CENT).max(MAX_AMOUNT);
