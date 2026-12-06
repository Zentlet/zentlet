const RECORD_NOT_FOUND = 'P2025';

export function isRecordNotFound(error: unknown): boolean {
  return (error as { code?: string }).code === RECORD_NOT_FOUND;
}

export async function deleteToConsume<T>(operation: () => Promise<T>): Promise<T | undefined> {
  try {
    return await operation();
  } catch (error) {
    if (isRecordNotFound(error)) {
      return undefined;
    }
    throw error;
  }
}
