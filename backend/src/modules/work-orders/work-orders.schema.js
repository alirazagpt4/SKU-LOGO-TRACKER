import { z } from 'zod';

export const workOrderCategoryEnum = z.enum([
    'social_media',
    'web_shoot',
]);

export const shootContentTypeEnum = z.enum([
    'web_and_ai_shoot',
]);

export const workOrderQaStatusEnum = z.enum([
    'pending',
    'approved',
    'rejected',
    'cancelled',
]);

const optionalPriceSchema = z.preprocess(
    (v) => (v === '' ? null : v),
    z.coerce.number().finite().min(0).nullable().optional(),
);

const optionalQtySchema = z.preprocess(
    (v) => (v === '' || v === null || v === undefined ? undefined : v),
    z.coerce.number().int().min(1).optional(),
);

export const socialWorkOrderItemInputSchema = z.object({
    articleId: z.string().trim().min(1).optional(),
    contentTypeId: z.string().trim().min(1, 'contentTypeId is required'),
    size: z.string().trim().max(100).nullable().optional(),
    color: z.string().trim().max(100).nullable().optional(),
    qty: optionalQtySchema,
    postLink: z.string().trim().max(500).nullable().optional(),
    price: optionalPriceSchema,
});

export const shootWorkOrderItemInputSchema = z.object({
    articleId: z.string().trim().min(1).optional(),
    shootType: shootContentTypeEnum,
    size: z.string().trim().max(100).nullable().optional(),
    color: z.string().trim().max(100).nullable().optional(),
    price: optionalPriceSchema,
});

export const workOrderIdParamSchema = z.object({
    id: z.string().trim().min(1, 'Work order id is required'),
});

export const listWorkOrdersQuerySchema = z.object({
    agencyId: z.string().trim().min(1).optional(),
    category: workOrderCategoryEnum.optional(),
    qaStatus: workOrderQaStatusEnum.optional(),
    articleId: z.string().trim().min(1).optional(),
    q: z.string().trim().min(1).optional(),
});

export const createWorkOrderSchema = z.object({
    workOrderCode: z.string().trim().min(1).max(100).optional().nullable(),
    category: workOrderCategoryEnum,
    articleId: z.string().trim().min(1, 'articleId is required'),
    agencyId: z.string().trim().min(1).optional(),
    qaStatus: workOrderQaStatusEnum.optional(),
    strictRates: z.boolean().optional(),
    socialItems: z.array(socialWorkOrderItemInputSchema).optional(),
    shootItems: z.array(shootWorkOrderItemInputSchema).optional(),
});

export const updateWorkOrderSchema = z
    .object({
        category: workOrderCategoryEnum.optional(),
        agencyId: z.string().trim().min(1).optional(),
        qaStatus: workOrderQaStatusEnum.optional(),
        strictRates: z.boolean().optional(),
        preserveManualPrices: z.boolean().optional(),
    })
    .refine((data) => Object.keys(data).length > 0, {
        message: 'At least one field must be provided for update',
    });
