import { z } from 'zod';

export const workOrderCategoryEnum = z.enum([
    'web_shoot',
    'ai_shoot',
    'sample_prep',
    'production',
    'other',
]);

export const workOrderQaStatusEnum = z.enum([
    'pending',
    'approved',
    'rejected',
]);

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
    workOrderCode: z.string().trim().min(1, 'workOrderCode is required').max(100),
    category: workOrderCategoryEnum,
    articleId: z.string().trim().min(1, 'articleId is required'),
    agencyId: z.string().trim().min(1).optional(),
    qaStatus: workOrderQaStatusEnum.optional(),
});

export const updateWorkOrderSchema = z
    .object({
        category: workOrderCategoryEnum.optional(),
        agencyId: z.string().trim().min(1).optional(),
        qaStatus: workOrderQaStatusEnum.optional(),
    })
    .refine((data) => Object.keys(data).length > 0, {
        message: 'At least one field must be provided for update',
    });