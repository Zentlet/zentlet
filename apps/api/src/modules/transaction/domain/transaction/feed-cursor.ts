import type { FeedCursor } from './transaction';

type EncodedFeedCursor = {
  date: string;
  createdAt: string;
  id: string;
};

const ISO_DATE_LENGTH = 'YYYY-MM-DD'.length;

function isDateString(value: unknown): value is string {
  return typeof value === 'string' && !Number.isNaN(Date.parse(value));
}

function isEncodedFeedCursor(value: Partial<EncodedFeedCursor>): value is EncodedFeedCursor {
  return isDateString(value.date) && isDateString(value.createdAt) && typeof value.id === 'string';
}

export function encodeFeedCursor(position: FeedCursor): string {
  const encoded: EncodedFeedCursor = {
    date: position.transactionDate.toISOString().slice(0, ISO_DATE_LENGTH),
    createdAt: position.createdAt.toISOString(),
    id: position.id,
  };
  return Buffer.from(JSON.stringify(encoded)).toString('base64url');
}

export function decodeFeedCursor(cursor: string): FeedCursor | null {
  try {
    const decoded = JSON.parse(Buffer.from(cursor, 'base64url').toString()) as Partial<EncodedFeedCursor>;
    if (!isEncodedFeedCursor(decoded)) {
      return null;
    }
    return { transactionDate: new Date(decoded.date), createdAt: new Date(decoded.createdAt), id: decoded.id };
  } catch {
    return null;
  }
}
