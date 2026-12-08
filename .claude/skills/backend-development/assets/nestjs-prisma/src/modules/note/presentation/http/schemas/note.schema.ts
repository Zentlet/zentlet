import { z } from 'zod';

const NOTE_LIMITS = {
  title: 120,
  body: 5000,
} as const;

export const createNoteSchema = z.object({
  id: z.uuid(),
  title: z.string().trim().min(1).max(NOTE_LIMITS.title),
  body: z.string().max(NOTE_LIMITS.body).nullable().optional(),
});

export type CreateNoteBody = z.infer<typeof createNoteSchema>;
