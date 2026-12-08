import { z } from 'zod';

const recipientSchema = z.object({ Email: z.string() });

export const postmarkInboundSchema = z.object({
  MessageID: z.string().min(1),
  From: z.string(),
  OriginalRecipient: z.string().optional(),
  ToFull: z.array(recipientSchema).optional(),
  CcFull: z.array(recipientSchema).optional(),
  BccFull: z.array(recipientSchema).optional(),
  Subject: z.string().default(''),
  TextBody: z.string().default(''),
  HtmlBody: z.string().default(''),
  Date: z.string().optional(),
  Headers: z.array(z.object({ Name: z.string(), Value: z.string() })).default([]),
});
export type PostmarkInbound = z.infer<typeof postmarkInboundSchema>;
