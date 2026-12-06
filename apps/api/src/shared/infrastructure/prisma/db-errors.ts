function hasPrismaErrorCode(error: unknown, code: string): boolean {
  return typeof error === 'object' && error !== null && (error as { code?: string }).code === code;
}

export function isUniqueViolation(error: unknown): boolean {
  return hasPrismaErrorCode(error, 'P2002');
}

export function isForeignKeyViolation(error: unknown): boolean {
  return hasPrismaErrorCode(error, 'P2003');
}

export function isRecordNotFound(error: unknown): boolean {
  return hasPrismaErrorCode(error, 'P2025');
}

export function uniqueViolationTarget(error: unknown): string[] | null {
  if (!isUniqueViolation(error)) {
    return null;
  }
  const meta = (error as { meta?: { target?: unknown } }).meta;
  return Array.isArray(meta?.target) ? (meta.target as string[]) : null;
}
