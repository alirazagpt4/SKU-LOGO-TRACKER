import { z } from 'zod';

export const workOrderIdParamSchema = z.object({
    id: z.string().uuid('Invalid work order id'),
});

export const shootItemIdParamSchema = z.object({
    itemId: z.string().uuid('Invalid shoot work order item id'),
});

export const shootTypeEnum = z.enum(['web_shoot', 'ai_shoot']);
export const shootQaStatusEnum = z.enum(['pending', 'approved', 'rejected', 'cancelled']);

export const createShootItemSchema = z.object({
    articleId: z.string().uuid('articleId must be a valid UUID'),
    shootType: shootTypeEnum,
    agencyId: z.string().uuid('agencyId must be a valid UUID').optional(),
    size: z.string().trim().min(1, 'size is required').max(50),
    color: z.string().trim().max(50).optional().nullable(),
    price: z.number().nonnegative('price must be zero or greater').optional().nullable(),
    qaNote: z.string().trim().max(1000).optional().nullable(),
});

export const updateShootItemSchema = z
    .object({
        articleId: z.string().uuid('articleId must be a valid UUID').optional(),
        agencyId: z.string().uuid('agencyId must be a valid UUID').optional(),
        shootType: shootTypeEnum.optional(),
        size: z.string().trim().min(1, 'size cannot be empty').max(50).optional(),
        color: z.string().trim().max(50).optional().nullable(),
        price: z.number().nonnegative('price must be zero or greater').optional().nullable(),
        qaStatus: shootQaStatusEnum.optional(),
        qaNote: z.string().trim().max(1000).optional().nullable(),
    })
    .refine((data) => Object.keys(data).length > 0, {
        message: 'At least one field must be provided for update',
    })
    .refine(
        (data) => data.qaStatus !== 'rejected' || Boolean(data.qaNote && data.qaNote.trim().length > 0),
        {
            message: 'qaNote is required when rejecting a content type',
            path: ['qaNote'],
        },
    );
