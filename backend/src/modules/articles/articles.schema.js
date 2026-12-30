import { z } from 'zod';

export const overallStatusSchema = z.enum([
    'not_started',
    'pending',
    'delayed',
    'done',
]);

const optionalClassificationFieldSchema = z
    .string()
    .trim()
    .max(120)
    .transform((val) => (val === '' ? null : val))
    .nullable()
    .optional();

export const articleIdParamSchema = z.object({
    id: z.string().uuid('Invalid article ID format'),
});

export const listArticlesQuerySchema = z.object({
    overallStatus: overallStatusSchema.optional(),
    vendor: z.string().trim().min(1).max(120).optional(),
    articleDepartment: z.string().trim().min(1).max(120).optional(),
    articleClass: z.string().trim().min(1).max(120).optional(),
    articleSubclass: z.string().trim().min(1).max(120).optional(),
    articleType: z.string().trim().min(1).max(120).optional(),
    q: z.string().trim().min(1).max(120).optional(),
});

export const createArticleSchema = z.object({
    skuCode: z
        .string()
        .trim()
        .min(2)
        .max(64)
        .transform((val) => val.toUpperCase()),
    articleCode: optionalClassificationFieldSchema,
    articleColor: optionalClassificationFieldSchema,
    articleDepartment: optionalClassificationFieldSchema,
    articleClass: optionalClassificationFieldSchema,
    articleSubclass: optionalClassificationFieldSchema,
    articleType: optionalClassificationFieldSchema,
    name: z.string().trim().min(1).max(150).nullable().optional(),
    vendor: z.string().trim().min(1).max(120).nullable().optional(),
});

export const updateArticleSchema = z
    .object({
        articleCode: optionalClassificationFieldSchema,
        articleColor: optionalClassificationFieldSchema,
        articleDepartment: optionalClassificationFieldSchema,
        articleClass: optionalClassificationFieldSchema,
        articleSubclass: optionalClassificationFieldSchema,
        articleType: optionalClassificationFieldSchema,
        name: z.string().trim().min(1).max(150).nullable().optional(),
        vendor: z.string().trim().min(1).max(120).nullable().optional(),
        step1SampleReceived: z.boolean().optional(),
        step2WebShootReceived: z.boolean().optional(),
        step3AiShootReceived: z.boolean().optional(),
        step4SampleReturned: z.boolean().optional(),
        step5ProductionReceived: z.boolean().optional(),
        step6LiveOnShopify: z.boolean().optional(),
    })
    .refine((data) => Object.keys(data).length > 0, {
        message: 'At least one field must be provided for update',
    });
