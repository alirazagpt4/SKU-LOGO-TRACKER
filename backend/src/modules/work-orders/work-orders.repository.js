import { prisma } from '../../config/db.js';

const workOrderInclude = {
    article: {
        select: {
            id: true,
            skuCode: true,
            name: true,
            vendor: true,
            overallStatus: true,
            step6LiveOnShopify: true,
            articleQaDone: true,
            articleQaDoneAt: true,
        },
    },
    agency: {
        select: {
            id: true,
            name: true,
            active: true,
        },
    },
    createdBy: {
        select: {
            id: true,
            name: true,
            email: true,
            role: true,
        },
    },
    qaApprovedBy: {
        select: {
            id: true,
            name: true,
            email: true,
            role: true,
        },
    },
    socialItems: {
        include: {
            contentType: {
                select: {
                    id: true,
                    key: true,
                    label: true,
                    active: true,
                    allowLiveLink: true,
                    sortOrder: true,
                },
            },
            agency: { select: { id: true, name: true } },
        },
        orderBy: { createdAt: 'asc' },
    },
    shootItems: {
        include: {
            agency: { select: { id: true, name: true } },
        },
        orderBy: { createdAt: 'asc' },
    },
};

function buildArticleSearchWhere(q) {
    if (!q) return {};
    return {
        OR: [
            { skuCode: { contains: q, mode: 'insensitive' } },
            { name: { contains: q, mode: 'insensitive' } },
            { vendor: { contains: q, mode: 'insensitive' } },
        ],
    };
}

function getLatestItemByType(items, getTypeKey) {
    const latest = new Map();
    for (const item of items) {
        if (item.qaStatus === 'cancelled') continue;
        const typeKey = getTypeKey(item);
        if (!typeKey) continue;
        const prev = latest.get(typeKey);
        const curTime = new Date(item.updatedAt || item.createdAt || 0).getTime();
        const prevTime = new Date(prev?.updatedAt || prev?.createdAt || 0).getTime();
        if (!prev || curTime >= prevTime) {
            latest.set(typeKey, item);
        }
    }
    return latest;
}

export function listWorkOrders(where = {}) {
    return prisma.workOrder.findMany({
        where,
        include: workOrderInclude,
        orderBy: { createdAt: 'desc' },
    });
}

export function findWorkOrderById(id) {
    return prisma.workOrder.findUnique({
        where: { id },
        include: workOrderInclude,
    });
}

export function findWorkOrderByCode(workOrderCode) {
    return prisma.workOrder.findUnique({
        where: { workOrderCode },
        select: { id: true, workOrderCode: true, agencyId: true },
    });
}

export function findArticleSummaryById(articleId) {
    return prisma.article.findUnique({
        where: { id: articleId },
        select: {
            id: true,
            skuCode: true,
            name: true,
            step1SampleReceived: true,
            step6LiveOnShopify: true,
            articleQaDone: true,
        },
    });
}

export async function listSocialEligibleArticles(q = '', { agencyId } = {}) {
    const searchWhere = buildArticleSearchWhere(q);

    const baseSelect = {
        id: true,
        skuCode: true,
        name: true,
        vendor: true,
        step2WebShootReceived: true,
        step3AiShootReceived: true,
        step6LiveOnShopify: true,
        step6LiveOnShopifyAt: true,
        articleQaDone: true,
        articleQaDoneAt: true,
    };

    const articles = await prisma.article.findMany({
        where: {
            step6LiveOnShopify: true,
            ...searchWhere,
        },
        select: baseSelect,
        orderBy: [{ skuCode: 'asc' }],
    });

    if (!articles.length) return [];

    // Agar agencyId nahi diya gaya, to un articles ko eligible rakho jinke
    // saare active content types abhi approved nahi hain (ya koi item hi nahi).
    if (!agencyId) {
        const activeContentTypes = await prisma.contentType.findMany({
            where: { active: true },
            select: { id: true },
        });
        const requiredTypeIds = activeContentTypes.map((ct) => ct.id);
        if (!requiredTypeIds.length) return articles;

        const items = await prisma.socialWorkOrderItem.findMany({
            where: {
                articleId: { in: articles.map((a) => a.id) },
                contentTypeId: { in: requiredTypeIds },
            },
            select: {
                articleId: true,
                contentTypeId: true,
                qaStatus: true,
                createdAt: true,
                updatedAt: true,
            },
        });

        const itemsByArticle = new Map();
        for (const item of items) {
            const list = itemsByArticle.get(item.articleId) || [];
            list.push(item);
            itemsByArticle.set(item.articleId, list);
        }

        return articles.filter((article) => {
            const latestByType = getLatestItemByType(
                itemsByArticle.get(article.id) || [],
                (it) => it.contentTypeId,
            );
            const allApproved = requiredTypeIds.every(
                (typeId) => latestByType.get(typeId)?.qaStatus === 'approved',
            );
            return !allApproved;
        });
    }

    const enabledRates = await prisma.agencyContentRate.findMany({
        where: {
            agencyId,
            enabled: true,
            contentType: { active: true },
        },
        select: { contentTypeId: true },
    });
    const requiredTypeIds = enabledRates.map((r) => r.contentTypeId);
    if (!requiredTypeIds.length) return [];

    const items = await prisma.socialWorkOrderItem.findMany({
        where: {
            agencyId,
            articleId: { in: articles.map((a) => a.id) },
            contentTypeId: { in: requiredTypeIds },
        },
        select: {
            articleId: true,
            contentTypeId: true,
            qaStatus: true,
            createdAt: true,
            updatedAt: true,
        },
    });

    const itemsByArticle = new Map();
    for (const item of items) {
        const list = itemsByArticle.get(item.articleId) || [];
        list.push(item);
        itemsByArticle.set(item.articleId, list);
    }

    return articles.filter((article) => {
        const latestByType = getLatestItemByType(
            itemsByArticle.get(article.id) || [],
            (it) => it.contentTypeId,
        );
        const allApproved = requiredTypeIds.every(
            (typeId) => latestByType.get(typeId)?.qaStatus === 'approved',
        );
        return !allApproved;
    });
}

export async function listShootEligibleArticles(q = '', { agencyId } = {}) {
    const searchWhere = buildArticleSearchWhere(q);

    const baseSelect = {
        id: true,
        skuCode: true,
        name: true,
        vendor: true,
        step1SampleReceived: true,
        step1SampleReceivedAt: true,
        step2WebShootReceived: true,
        step3AiShootReceived: true,
    };

    const articles = await prisma.article.findMany({
        where: {
            step1SampleReceived: true,
            ...searchWhere,
        },
        select: baseSelect,
        orderBy: [{ skuCode: 'asc' }],
    });

    if (!articles.length) return [];

    if (!agencyId) {
        const requiredShootTypes = ['web_shoot', 'ai_shoot'];
        const items = await prisma.shootWorkOrderItem.findMany({
            where: {
                articleId: { in: articles.map((a) => a.id) },
                shootType: { in: requiredShootTypes },
            },
            select: {
                articleId: true,
                shootType: true,
                qaStatus: true,
                createdAt: true,
                updatedAt: true,
            },
        });

        const itemsByArticle = new Map();
        for (const item of items) {
            const list = itemsByArticle.get(item.articleId) || [];
            list.push(item);
            itemsByArticle.set(item.articleId, list);
        }

        return articles.filter((article) => {
            const latestByType = getLatestItemByType(
                itemsByArticle.get(article.id) || [],
                (it) => it.shootType,
            );
            const allApproved = requiredShootTypes.every(
                (shootType) => latestByType.get(shootType)?.qaStatus === 'approved',
            );
            return !allApproved;
        });
    }

    const enabledRates = await prisma.agencyShootRate.findMany({
        where: {
            agencyId,
            enabled: true,
        },
        select: { shootType: true },
    });
    const requiredShootTypes = enabledRates.map((r) => r.shootType);
    if (!requiredShootTypes.length) return [];

    const items = await prisma.shootWorkOrderItem.findMany({
        where: {
            agencyId,
            articleId: { in: articles.map((a) => a.id) },
            shootType: { in: requiredShootTypes },
        },
        select: {
            articleId: true,
            shootType: true,
            qaStatus: true,
            createdAt: true,
            updatedAt: true,
        },
    });

    const itemsByArticle = new Map();
    for (const item of items) {
        const list = itemsByArticle.get(item.articleId) || [];
        list.push(item);
        itemsByArticle.set(item.articleId, list);
    }

    return articles.filter((article) => {
        const latestByType = getLatestItemByType(
            itemsByArticle.get(article.id) || [],
            (it) => it.shootType,
        );
        const allApproved = requiredShootTypes.every(
            (shootType) => latestByType.get(shootType)?.qaStatus === 'approved',
        );
        return !allApproved;
    });
}

export function findAgencySummaryById(agencyId) {
    return prisma.agency.findUnique({
        where: { id: agencyId },
        select: { id: true, name: true },
    });
}

export function findAgencyWithRatesById(agencyId) {
    return prisma.agency.findUnique({
        where: { id: agencyId },
        select: {
            id: true,
            name: true,
            active: true,
            shootRates: {
                select: {
                    id: true,
                    shootType: true,
                    enabled: true,
                    price: true,
                },
            },
            contentRates: {
                select: {
                    id: true,
                    contentTypeId: true,
                    enabled: true,
                    price: true,
                },
            },
        },
    });
}

export function createWorkOrder(data) {
    return prisma.workOrder.create({
        data,
        include: workOrderInclude,
    });
}

export function updateWorkOrder(id, data) {
    return prisma.workOrder.update({
        where: { id },
        data,
        include: workOrderInclude,
    });
}

export function updateWorkOrderAndArticleStep(id, data, articleId, stepData) {
    return prisma.$transaction(async (tx) => {
        const updatedWorkOrder = await tx.workOrder.update({
            where: { id },
            data,
            include: workOrderInclude,
        });

        if (stepData) {
            await tx.article.update({
                where: { id: articleId },
                data: stepData,
            });
        }

        return updatedWorkOrder;
    });
}

export function deleteWorkOrder(id) {
    return prisma.workOrder.delete({
        where: { id },
        select: { id: true, workOrderCode: true },
    });
}

export { workOrderInclude };
