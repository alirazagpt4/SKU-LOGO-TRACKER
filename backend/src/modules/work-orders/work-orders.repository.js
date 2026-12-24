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

function toTimestamp(item) {
    const u = new Date(item?.updatedAt || 0).getTime();
    const c = new Date(item?.createdAt || 0).getTime();
    return Number.isNaN(u) ? c : u;
}

// Keep cancelled items in history so true latest status decides lock vs unlock.
function getLatestItemByType(items, getTypeKey) {
    const latest = new Map();
    for (const item of items) {
        const typeKey = getTypeKey(item);
        if (!typeKey) continue;
        const prev = latest.get(typeKey);
        if (!prev) {
            latest.set(typeKey, item);
            continue;
        }
        const curTs = toTimestamp(item);
        const prevTs = toTimestamp(prev);
        if (curTs > prevTs) {
            latest.set(typeKey, item);
        } else if (curTs === prevTs) {
            const curCreated = new Date(item?.createdAt || 0).getTime();
            const prevCreated = new Date(prev?.createdAt || 0).getTime();
            if (curCreated >= prevCreated) {
                latest.set(typeKey, item);
            }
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
    const normalized =
        typeof workOrderCode === 'string'
            ? workOrderCode.trim().toUpperCase()
            : workOrderCode;
    return prisma.workOrder.findUnique({
        where: { workOrderCode: normalized },
        select: { id: true, workOrderCode: true, agencyId: true },
    });
}

export function findActiveSocialItemLock(articleId, contentTypeId, tx = prisma) {
    return tx.socialWorkOrderItem.findFirst({
        where: {
            articleId,
            contentTypeId,
            qaStatus: { not: 'cancelled' },
        },
        select: {
            id: true,
            workOrderId: true,
            agencyId: true,
            qaStatus: true,
        },
    });
}

export function findActiveShootItemLock(articleId, shootType, tx = prisma) {
    return tx.shootWorkOrderItem.findFirst({
        where: {
            articleId,
            shootType,
            qaStatus: { not: 'cancelled' },
        },
        select: {
            id: true,
            workOrderId: true,
            agencyId: true,
            qaStatus: true,
        },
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

    const activeContentTypes = await prisma.contentType.findMany({
        where: { active: true },
        select: { id: true },
    });
    const allActiveTypeIds = activeContentTypes.map((ct) => ct.id);
    if (!allActiveTypeIds.length) return [];

    let agencyEnabledTypeIds = allActiveTypeIds;

    if (agencyId) {
        const enabledRates = await prisma.agencyContentRate.findMany({
            where: {
                agencyId,
                enabled: true,
                contentType: { active: true },
            },
            select: { contentTypeId: true },
        });
        const enabledSet = new Set(enabledRates.map((r) => r.contentTypeId));
        agencyEnabledTypeIds = allActiveTypeIds.filter((id) => enabledSet.has(id));
    }

    // Cross-agency lookup: agencyId filter intentionally omitted so work from other agencies counts.
    const items = await prisma.socialWorkOrderItem.findMany({
        where: {
            articleId: { in: articles.map((a) => a.id) },
            contentTypeId: { in: allActiveTypeIds },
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

        // Hide only when EVERY active company content type is approved.
        const allCompanyActiveApproved = allActiveTypeIds.every(
            (typeId) => latestByType.get(typeId)?.qaStatus === 'approved',
        );
        if (allCompanyActiveApproved) return false;

        if (!agencyId) return true;

        // If agency has enabled types, show if at least one enabled type is unlocked (unassigned or cancelled).
        if (agencyEnabledTypeIds.length > 0) {
            const hasUnlockedEnabled = agencyEnabledTypeIds.some((typeId) => {
                const status = latestByType.get(typeId)?.qaStatus;
                return !status || status === 'cancelled';
            });
            if (hasUnlockedEnabled) return true;
        }

        // Otherwise keep visible if any active type is cancelled (so user can see it's pending re-assignment).
        return allActiveTypeIds.some(
            (typeId) => latestByType.get(typeId)?.qaStatus === 'cancelled',
        );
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

    const requiredShootTypes = ['web_shoot', 'ai_shoot'];
    let agencyEnabledShootTypes = requiredShootTypes;

    if (agencyId) {
        const enabledRates = await prisma.agencyShootRate.findMany({
            where: {
                agencyId,
                enabled: true,
            },
            select: { shootType: true },
        });
        const enabledSet = new Set(enabledRates.map((r) => r.shootType));
        agencyEnabledShootTypes = requiredShootTypes.filter((t) => enabledSet.has(t));
    }

    // Cross-agency lookup: agencyId filter intentionally omitted.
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

        // Hide only when BOTH web_shoot and ai_shoot are approved.
        const allCompanyShootApproved = requiredShootTypes.every(
            (shootType) => latestByType.get(shootType)?.qaStatus === 'approved',
        );
        if (allCompanyShootApproved) return false;

        if (!agencyId) return true;

        if (agencyEnabledShootTypes.length > 0) {
            const hasUnlockedEnabled = agencyEnabledShootTypes.some((shootType) => {
                const status = latestByType.get(shootType)?.qaStatus;
                return !status || status === 'cancelled';
            });
            if (hasUnlockedEnabled) return true;
        }

        return requiredShootTypes.some(
            (shootType) => latestByType.get(shootType)?.qaStatus === 'cancelled',
        );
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
