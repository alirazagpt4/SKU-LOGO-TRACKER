import { z } from 'zod';

export const agencyIdParamSchema = z.object({
    id: z.string().uuid('Invalid agency id'),
});

export const listAgenciesQuerySchema = z.object({
    active: z
        .enum(['true', 'false'])
        .optional()
        .transform((val) => {
            if (val === 'true') return true;
            if (val === 'false') return false;
            return undefined;
        }),
    search: z.string().trim().min(1).max(120).optional(),
});

export const createAgencySchema = z.object({
    name: z.string().trim().min(1, 'Agency name is required').max(120),
    active: z.boolean().optional().default(true),
});

export const updateAgencySchema = z
    .object({
        name: z.string().trim().min(1, 'Agency name cannot be empty').max(120).optional(),
        active: z.boolean().optional(),
    })
    .refine((data) => data.name !== undefined || data.active !== undefined, {
        message: 'At least one field (name or active) must be provided',
    });