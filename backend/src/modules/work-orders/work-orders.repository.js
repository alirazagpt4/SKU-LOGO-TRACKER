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

// Rejected stays with agency for re-approval; only cancelled releases back to eligible pool
const ACTIVE_SOCIAL_BLOCK = {
    some: {
        OR: [
            { qaStatus: 'pending' },
            { qaStatus: 'approved' },
            { qaStatus: 'rejected' },
            { liveAt: { not: null } },
        ],
    },
};

const ACTIVE_SHOOT_BLOCK = {
    some: {
        OR: [
            { qaStatus: 'pending' },
            { qaStatus: 'approved' },
            { qaStatus: 'rejected' },
        ],
    },
};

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

export function listSocialEligibleArticles(q = '') {
    const where = {
        step6LiveOnShopify: true,
        NOT: { socialWorkOrderItems: ACTIVE_SOCIAL_BLOCK },
        ...(q
            ? {
                OR: [
                    { skuCode: { contains: q, mode: 'insensitive' } },
                    { name: { contains: q, mode: 'insensitive' } },
                    { vendor: { contains: q, mode: 'insensitive' } },
                ],
            }
            : {}),
    };

    return prisma.article.findMany({
        where,
        select: {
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
        },
        orderBy: [{ skuCode: 'asc' }],
    });
}

export function listShootEligibleArticles(q = '') {
    const where = {
        step1SampleReceived: true,
        NOT: { shootWorkOrderItems: ACTIVE_SHOOT_BLOCK },
        ...(q
            ? {
                OR: [
                    { skuCode: { contains: q, mode: 'insensitive' } },
                    { name: { contains: q, mode: 'insensitive' } },
                    { vendor: { contains: q, mode: 'insensitive' } },
                ],
            }
            : {}),
    };

    return prisma.article.findMany({
        where,
        select: {
            id: true,
            skuCode: true,
            name: true,
            vendor: true,
            step1SampleReceived: true,
            step1SampleReceivedAt: true,
            step2WebShootReceived: true,
            step3AiShootReceived: true,
        },
        orderBy: [{ skuCode: 'asc' }],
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
