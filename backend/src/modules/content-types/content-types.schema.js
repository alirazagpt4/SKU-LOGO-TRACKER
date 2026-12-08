import { z } from 'zod';

export const contentTypeIdParamSchema = z.object({
    id: z.string().uuid('Invalid content type id'),
});

export const listContentTypesQuerySchema = z.object({
    includeInactive: z
        .enum(['true', 'false'])
        .optional()
        .transform((v) => v === 'true'),
});

export const createContentTypeSchema = z.object({
    key: z
        .string()
        .trim()
        .min(1, 'key is required')
        .max(50)
        .transform((v) =>
            v
                .toLowerCase()
                .replace(/[^a-z0-9_]+/g, '_')
                .replace(/^_+|_+$/g, ''),
        )
        .refine((v) => v.length > 0, 'key must contain alphanumeric characters'),
    label: z.string().trim().min(1, 'label is required').max(100),
    description: z.string().trim().max(500).optional().nullable(),
    allowLiveLink: z.boolean().optional().default(true),
    sortOrder: z.coerce.number().int().min(0).optional().default(0),
    active: z.boolean().optional().default(true),
});

export const updateContentTypeSchema = z
    .object({
        label: z.string().trim().min(1).max(100).optional(),
        description: z.string().trim().max(500).optional().nullable(),
        allowLiveLink: z.boolean().optional(),
        sortOrder: z.coerce.number().int().min(0).optional(),
        active: z.boolean().optional(),
    })
    .refine((data) => Object.keys(data).length > 0, {
        message: 'At least one field must be provided for update',
    });