const COMBINING_MARKS = /[̀-ͯ]/g;

export function foldAccentsAndCase(text: string): string {
  return text.toLowerCase().normalize('NFD').replace(COMBINING_MARKS, '');
}

export function normalizeText(text: string): string {
  return foldAccentsAndCase(text).trim();
}
