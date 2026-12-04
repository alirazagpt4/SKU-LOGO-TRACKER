import { z } from 'zod';

export const workOrderIdParamSchema = z.object({
    id: z.string().uuid('Invalid work order id'),
});

export const socialItemIdParamSchema = z.object({
    itemId: z.string().uuid('Invalid social work order item id'),
});

export const socialQaStatusEnum = z.enum(['pending', 'approved', 'rejected']);

export const createSocialItemSchema = z.object({
    articleId: z.string().uuid('articleId must be a valid UUID'),
    contentTypeId: z.string().uuid('contentTypeId must be a valid UUID'),
    postLink: z.string().trim().url('postLink must be a valid URL').max(1000).optional().nullable(),
    liveAt: z.string().datetime({ offset: true }).optional().nullable(),
    qaNote: z.string().trim().max(1000).optional().nullable(),
});

export const updateSocialItemSchema = z
    .object({
        contentTypeId: z.string().uuid('contentTypeId must be a valid UUID').optional(),
        qaStatus: socialQaStatusEnum.optional(),
        qaNote: z.string().trim().max(1000).optional().nullable(),
        postLink: z.string().trim().url('postLink must be a valid URL').max(1000).optional().nullable(),
        liveAt: z.string().datetime({ offset: true }).optional().nullable(),
    })
    .refine((data) => Object.keys(data).length > 0, {
        message: 'At least one field must be provided for update',
    });