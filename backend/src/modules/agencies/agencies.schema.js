import { z } from 'zod';

const SHOOT_CONTENT_TYPES = ['web_and_ai_shoot'];

const shootTypeSchema = z.preprocess(
    (val) => {
        if (val === 'web_shoot' || val === 'ai_shoot') {
            return 'web_and_ai_shoot';
        }
        return val;
    },
    z.enum(SHOOT_CONTENT_TYPES),
);

const shootRateInputSchema = z.object({
    shootType: shootTypeSchema,
    enabled: z.boolean().optional().default(false),
    price: z.union([z.number().min(0), z.string(), z.null()]).optional(),
});

const contentRateInputSchema = z.object({
    contentTypeId: z.string().uuid('Invalid content type id'),
    enabled: z.boolean().optional().default(false),
    price: z.union([z.number().min(0), z.string(), z.null()]).optional(),
});

const priceListInputSchema = z.object({
    shootRates: z.array(shootRateInputSchema).optional(),
    contentRates: z.array(contentRateInputSchema).optional(),
});

const optionalContactField = z.union([z.string().trim().max(120), z.null()]).optional();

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
    pocName: optionalContactField,
    pocPhone: optionalContactField,
    active: z.boolean().optional().default(true),
    priceList: priceListInputSchema.optional(),
    shootRates: z.array(shootRateInputSchema).optional(),
    contentRates: z.array(contentRateInputSchema).optional(),
});

export const updateAgencySchema = z
    .object({
        name: z.string().trim().min(1, 'Agency name cannot be empty').max(120).optional(),
        pocName: optionalContactField,
        pocPhone: optionalContactField,
        active: z.boolean().optional(),
        priceList: priceListInputSchema.optional(),
        shootRates: z.array(shootRateInputSchema).optional(),
        contentRates: z.array(contentRateInputSchema).optional(),
    })
    .refine(
        (data) =>
            data.name !== undefined ||
            data.pocName !== undefined ||
            data.pocPhone !== undefined ||
            data.active !== undefined ||
            data.priceList !== undefined ||
            data.shootRates !== undefined ||
            data.contentRates !== undefined,
        {
            message: 'At least one field must be provided',
        },
    );
