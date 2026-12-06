const RECORD_NOT_FOUND = 'P2025';

export function isRecordNotFound(error: unknown): boolean {
  return (error as { code?: string }).code === RECORD_NOT_FOUND;
}
