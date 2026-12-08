const ISO_DATE_LENGTH = 'YYYY-MM-DD'.length;

export function toIsoDate(date: Date): string {
  return date.toISOString().slice(0, ISO_DATE_LENGTH);
}

export function fromIsoDate(isoDate: string): Date {
  return new Date(isoDate);
}
