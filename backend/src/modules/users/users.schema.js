import { z } from 'zod';

const usernameSchema = z
    .string()
    .trim()
    .min(2, 'Username must be at least 2 characters')
    .max(50, 'Username must be at most 50 characters')
    .regex(/^[a-zA-Z0-9._-]+$/, 'Username can only contain letters, numbers, ., _, -')
    .toLowerCase();

export const createUserSchema = z.object({
    name: z.string().trim().min(2).max(100),
    username: usernameSchema.optional(), // UI se bhejna ho to yahin validate hoga
    email: z.string().trim().email().toLowerCase(),
    password: z.string().min(8).max(128),
    role: z.enum(['admin', 'editor', 'viewer']).default('viewer'),
    agencyId: z.preprocess(
        (v) => (v === '' ? null : v),
        z.string().uuid().nullable().optional()
    ),
});

export const userIdParamSchema = z.object({
    id: z.string().uuid('Invalid user ID format'),
});

export const updateUserStatusSchema = z.object({
    active: z.boolean(),
});
