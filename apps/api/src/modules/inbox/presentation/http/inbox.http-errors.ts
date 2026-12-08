import { HttpException } from '@nestjs/common';

import type { InboxError } from '../../domain/inbox.errors';

const INBOX_ERRORS: Record<InboxError, readonly [message: string, status: number]> = {
  not_found: ['Inbox item not found', 404],
  category_not_found: ['Category not found', 422],
  sender_not_found: ['Sender not found', 404],
  invalid_sender: ['Invalid sender', 422],
  email_import_unavailable: ['Email import is not configured', 503],
};

export function inboxHttpError(error: InboxError): HttpException {
  const [message, status] = INBOX_ERRORS[error];
  return new HttpException({ message }, status);
}
