import { type PipeTransform, UnprocessableEntityException } from '@nestjs/common';
import type { z } from 'zod';

export class UnprocessableEntitySchemaPipe<Schema extends z.ZodType> implements PipeTransform<unknown, z.infer<Schema>> {
  constructor(
    private readonly schema: Schema,
    private readonly messageWhenIssueHasNoPath: string,
  ) {}

  transform(value: unknown): z.infer<Schema> {
    const result = this.schema.safeParse(value);
    if (result.success) {
      return result.data;
    }

    const firstIssue = result.error.issues[0];
    const path = firstIssue?.path.join('.');
    throw new UnprocessableEntityException({
      message: firstIssue && path ? `${path}: ${firstIssue.message}` : this.messageWhenIssueHasNoPath,
    });
  }
}
