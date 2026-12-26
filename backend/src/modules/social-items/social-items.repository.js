import { prisma } from '../../config/db.js';

const socialItemInclude = {
    article: {
        select: {
            id: true,
            skuCode: true,
            name: true,
            step6LiveOnShopify: true,
            articleQaDone: true,
            articleQaDoneAt: true,
        },
    },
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

export function findWorkOrderForSocial(workOrderId, tx = prisma) {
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
            step6LiveOnShopify: true,
            articleQaDone: true,
        },
    });
}

export function findActiveContentTypeById(contentTypeId, tx = prisma) {
    return tx.contentType.findUnique({
        where: { id: contentTypeId },
        select: { id: true, key: true, label: true, active: true },
    });
}

export function findActiveSocialItemLock(
    articleId,
    contentTypeId,
    excludeItemId = null,
    tx = prisma,
) {
    return tx.socialWorkOrderItem.findFirst({
        where: {
            articleId,
            contentTypeId,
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

export function findAgencySummaryById(agencyId, tx = prisma) {
    return tx.agency.findUnique({
        where: { id: agencyId },
        select: { id: true, name: true, active: true },
    });
}

export function listSocialItemsByWorkOrder(workOrderId, tx = prisma) {
    return tx.socialWorkOrderItem.findMany({
        where: { workOrderId },
        include: socialItemInclude,
        orderBy: [{ createdAt: 'asc' }],
    });
}

export function findSocialItemById(itemId, tx = prisma) {
    return tx.socialWorkOrderItem.findUnique({
        where: { id: itemId },
        include: {
            ...socialItemInclude,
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

export function createSocialItem(data, tx = prisma) {
    return tx.socialWorkOrderItem.create({
        data,
        include: socialItemInclude,
    });
}

export function updateSocialItem(itemId, data, tx = prisma) {
    return tx.socialWorkOrderItem.update({
        where: { id: itemId },
        data,
        include: socialItemInclude,
    });
}

export function deleteSocialItem(itemId, tx = prisma) {
    return tx.socialWorkOrderItem.delete({
        where: { id: itemId },
        select: { id: true, workOrderId: true, articleId: true },
    });
}
