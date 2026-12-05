import { z } from 'zod';

export const newPasswordField = z.string().min(8).max(128);
