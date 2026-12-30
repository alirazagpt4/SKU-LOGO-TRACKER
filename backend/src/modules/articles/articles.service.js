import {
    createArticle,
    deleteArticle,
    findArticleById,
    findArticleBySkuCode,
    listArticles,
    updateArticle,
} from './articles.repository.js';

const STEP_FIELDS = [
    { flag: 'step1SampleReceived', timestamp: 'step1SampleReceivedAt' },
    { flag: 'step2WebShootReceived', timestamp: 'step2WebShootReceivedAt' },
    { flag: 'step3AiShootReceived', timestamp: 'step3AiShootReceivedAt' },
    { flag: 'step4SampleReturned', timestamp: 'step4SampleReturnedAt' },
    { flag: 'step5ProductionReceived', timestamp: 'step5ProductionReceivedAt' },
    { flag: 'step6LiveOnShopify', timestamp: 'step6LiveOnShopifyAt' },
];

const CLASSIFICATION_FIELDS = [
    'articleCode',
    'articleColor',
    'articleDepartment',
    'articleClass',
    'articleSubclass',
    'articleType',
];

function normalizeNullableString(value) {
    if (value === undefined) return undefined;
    if (value === null) return null;
    const trimmed = String(value).trim();
    return trimmed === '' ? null : trimmed;
}

export function deriveOverallStatus(steps) {
    const completedCount = STEP_FIELDS.filter(({ flag }) => Boolean(steps[flag])).length;

    if (completedCount === 0) {
        return 'not_started';
    }

    if (completedCount === STEP_FIELDS.length) {
        return 'done';
    }

    return 'pending';
}

function buildWhereClause(filters = {}) {
    const where = {};

    if (filters.overallStatus) {
        where.overallStatus = filters.overallStatus;
    }

    if (filters.vendor) {
        where.vendor = {
            contains: filters.vendor,
            mode: 'insensitive',
        };
    }

    if (filters.q) {
        where.OR = [
            { skuCode: { contains: filters.q, mode: 'insensitive' } },
            { articleCode: { contains: filters.q, mode: 'insensitive' } },
            { articleColor: { contains: filters.q, mode: 'insensitive' } },
            { articleDepartment: { contains: filters.q, mode: 'insensitive' } },
            { articleClass: { contains: filters.q, mode: 'insensitive' } },
            { articleSubclass: { contains: filters.q, mode: 'insensitive' } },
            { articleType: { contains: filters.q, mode: 'insensitive' } },
            { name: { contains: filters.q, mode: 'insensitive' } },
            { vendor: { contains: filters.q, mode: 'insensitive' } },
        ];
    }

    return where;
}

export function getAllArticles(filters) {
    return listArticles(buildWhereClause(filters));
}

export async function getArticleById(id) {
    const article = await findArticleById(id);
    if (!article) {
        const err = new Error('Article not found');
        err.statusCode = 404;
        err.code = 'NOT_FOUND';
        throw err;
    }
    return article;
}

export async function createNewArticle(input, actorUserId) {
    const existing = await findArticleBySkuCode(input.skuCode);
    if (existing) {
        const err = new Error('An article with this SKU code already exists');
        err.statusCode = 409;
        err.code = 'CONFLICT';
        throw err;
    }

    const initialSteps = {
        step1SampleReceived: false,
        step2WebShootReceived: false,
        step3AiShootReceived: false,
        step4SampleReturned: false,
        step5ProductionReceived: false,
        step6LiveOnShopify: false,
    };

    const classificationData = Object.fromEntries(
        CLASSIFICATION_FIELDS.map((field) => [field, normalizeNullableString(input[field]) ?? null])
    );

    return createArticle({
        skuCode: input.skuCode,
        ...classificationData,
        name: normalizeNullableString(input.name) ?? null,
        vendor: normalizeNullableString(input.vendor) ?? null,
        ...initialSteps,
        overallStatus: deriveOverallStatus(initialSteps),
        createdById: actorUserId,
        updatedById: actorUserId,
    });
}

export async function updateArticleById(id, input, actorUserId) {
    const existing = await findArticleById(id);
    if (!existing) {
        const err = new Error('Article not found');
        err.statusCode = 404;
        err.code = 'NOT_FOUND';
        throw err;
    }

    const now = new Date();
    const data = {
        updatedById: actorUserId,
    };

    if (input.name !== undefined) {
        data.name = normalizeNullableString(input.name);
    }

    if (input.vendor !== undefined) {
        data.vendor = normalizeNullableString(input.vendor);
    }

    for (const field of CLASSIFICATION_FIELDS) {
        if (input[field] !== undefined) {
            data[field] = normalizeNullableString(input[field]);
        }
    }

    const mergedSteps = {};

    for (const { flag, timestamp } of STEP_FIELDS) {
        const nextValue = input[flag] !== undefined ? input[flag] : existing[flag];
        mergedSteps[flag] = nextValue;

        if (input[flag] !== undefined && input[flag] !== existing[flag]) {
            data[flag] = input[flag];
            data[timestamp] = input[flag] ? now : null;
        }
    }

    // Live on Shopify can't be marked done before the product has actually
    // been shot — Sample Returned and Production Received stay independent
    // (they can legitimately happen in parallel with photography), but
    // publishing live requires both shoot steps to already be received.
    const isGoingLive = input.step6LiveOnShopify === true && existing.step6LiveOnShopify !== true;
    if (isGoingLive && (!mergedSteps.step2WebShootReceived || !mergedSteps.step3AiShootReceived)) {
        const err = new Error('Live on Shopify requires Web Shoot and AI Shoot to be received first.');
        err.statusCode = 400;
        err.code = 'VALIDATION_ERROR';
        throw err;
    }

    data.overallStatus = deriveOverallStatus(mergedSteps);

    return updateArticle(id, data);
}

export async function removeArticleById(id) {
    const existing = await findArticleById(id);
    if (!existing) {
        const err = new Error('Article not found');
        err.statusCode = 404;
        err.code = 'NOT_FOUND';
        throw err;
    }

    return deleteArticle(id);
}
