import { z } from 'zod';

export const workOrderIdParamSchema = z.object({
    id: z.string().uuid('Invalid work order id'),
});

export const socialItemIdParamSchema = z.object({
    itemId: z.string().uuid('Invalid social work order item id'),
});

export const socialQaStatusEnum = z.enum(['pending', 'approved', 'rejected', 'cancelled']);

const optionalQtySchema = z.preprocess(
    (v) => (v === '' || v === null || v === undefined ? undefined : v),
    z.coerce.number().int().min(1, 'qty must be at least 1').optional(),
);

export const createSocialItemSchema = z.object({
    articleId: z.string().uuid('articleId must be a valid UUID'),
    contentTypeId: z.string().uuid('contentTypeId must be a valid UUID'),
    agencyId: z.string().uuid('agencyId must be a valid UUID').optional(),
    size: z.string().trim().min(1, 'size is required').max(50),
    color: z.string().trim().max(50).optional().nullable(),
    qty: optionalQtySchema,
    price: z.number().nonnegative('price must be zero or greater').optional().nullable(),
    postLink: z.string().trim().url('postLink must be a valid URL').max(1000).optional().nullable(),
    liveAt: z.string().datetime({ offset: true }).optional().nullable(),
    qaNote: z.string().trim().max(1000).optional().nullable(),
});

export const updateSocialItemSchema = z
    .object({
        articleId: z.string().uuid('articleId must be a valid UUID').optional(),
        agencyId: z.string().uuid('agencyId must be a valid UUID').optional(),
        contentTypeId: z.string().uuid('contentTypeId must be a valid UUID').optional(),
        size: z.string().trim().min(1, 'size cannot be empty').max(50).optional(),
        color: z.string().trim().max(50).optional().nullable(),
        qty: optionalQtySchema,
        price: z.number().nonnegative('price must be zero or greater').optional().nullable(),
        qaStatus: socialQaStatusEnum.optional(),
        qaNote: z.string().trim().max(1000).optional().nullable(),
        postLink: z.string().trim().url('postLink must be a valid URL').max(1000).optional().nullable(),
        liveAt: z.string().datetime({ offset: true }).optional().nullable(),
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
