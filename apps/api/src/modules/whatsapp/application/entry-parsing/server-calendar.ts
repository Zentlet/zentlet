const NOON = 12;

export function serverTodayAtNoon(): Date {
  const date = new Date();
  date.setHours(NOON, 0, 0, 0);
  return date;
}

export function serverDaysAgoAtNoon(days: number): Date {
  const date = serverTodayAtNoon();
  date.setDate(date.getDate() - days);
  return date;
}

export function toServerLocalIsoDate(date: Date): string {
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
}

export function serverTodayIsoDate(): string {
  return toServerLocalIsoDate(serverTodayAtNoon());
}
