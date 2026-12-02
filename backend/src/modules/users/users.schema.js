import { z } from 'zod';

export const createUserSchema = z.object({
    name: z.string().trim().min(2).max(100),
    email: z.string().trim().email().toLowerCase(),
    password: z.string().min(8).max(128),
    role: z.enum(['admin', 'editor', 'viewer']).default('viewer'),
    agencyId: z.string().uuid().nullable().optional(),
});

export const userIdParamSchema = z.object({
    id: z.string().uuid('Invalid user ID format'),
});

export const updateUserStatusSchema = z.object({
    active: z.boolean(),
});