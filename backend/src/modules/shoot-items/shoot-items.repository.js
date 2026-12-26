import { prisma } from '../../config/db.js';

const shootItemInclude = {
    article: {
        select: {
            id: true,
            skuCode: true,
            name: true,
            step1SampleReceived: true,
            step2WebShootReceived: true,
            step3AiShootReceived: true,
        },
    },
    agency: {
        select: { id: true, name: true, active: true, dateLimit: true },
    },
    qaApprovedBy: {
        select: { id: true, name: true, email: true },
    },
    qaRejectedBy: {
        select: { id: true, name: true, email: true },
    },
};

export function findWorkOrderForShoot(workOrderId, tx = prisma) {
    return tx.workOrder.findUnique({
        where: { id: workOrderId },
        select: {
            id: true,
            workOrderCode: true,
            category: true,
            articleId: true,
            agencyId: true,
        },
    });
}

export function findArticleGateInfo(articleId, tx = prisma) {
    return tx.article.findUnique({
        where: { id: articleId },
        select: {
            id: true,
            skuCode: true,
            step1SampleReceived: true,
        },
    });
}

export function findAgencySummaryById(agencyId, tx = prisma) {
    return tx.agency.findUnique({
        where: { id: agencyId },
        select: { id: true, name: true, active: true, dateLimit: true },
    });
}

export function findActiveShootItemLock(articleId, shootType, excludeItemId = null, tx = prisma) {
    return tx.shootWorkOrderItem.findFirst({
        where: {
            articleId,
            shootType,
            qaStatus: { not: 'cancelled' },
            ...(excludeItemId ? { id: { not: excludeItemId } } : {}),
        },
        select: {
            id: true,
            workOrderId: true,
            agencyId: true,
            qaStatus: true,
        },
    });
}

export function listShootItemsByWorkOrder(workOrderId, tx = prisma) {
    return tx.shootWorkOrderItem.findMany({
        where: { workOrderId },
        include: shootItemInclude,
        orderBy: [{ createdAt: 'asc' }],
    });
}

export function findShootItemById(itemId, tx = prisma) {
    return tx.shootWorkOrderItem.findUnique({
        where: { id: itemId },
        include: {
            ...shootItemInclude,
            workOrder: {
                select: {
                    id: true,
                    workOrderCode: true,
                    category: true,
                    agencyId: true,
                },
            },
        },
    });
}

export function createShootItem(data, tx = prisma) {
    return tx.shootWorkOrderItem.create({
        data,
        include: shootItemInclude,
    });
}

export function updateShootItem(itemId, data, tx = prisma) {
    return tx.shootWorkOrderItem.update({
        where: { id: itemId },
        data,
        include: shootItemInclude,
    });
}

export function deleteShootItem(itemId, tx = prisma) {
    return tx.shootWorkOrderItem.delete({
        where: { id: itemId },
        select: { id: true, workOrderId: true, articleId: true },
    });
}
