import { prisma } from '../../config/db.js';

const userSummarySelect = {
    id: true,
    name: true,
    email: true,
    role: true,
};

export const articleSelect = {
    id: true,
    skuCode: true,
    articleCode: true,
    articleColor: true,
    articleDepartment: true,
    articleClass: true,
    articleSubclass: true,
    articleType: true,
    name: true,
    vendor: true,
    dateAdded: true,
    step1SampleReceived: true,
    step1SampleReceivedAt: true,
    step2WebShootReceived: true,
    step2WebShootReceivedAt: true,
    step3AiShootReceived: true,
    step3AiShootReceivedAt: true,
    step4SampleReturned: true,
    step4SampleReturnedAt: true,
    step5ProductionReceived: true,
    step5ProductionReceivedAt: true,
    step6LiveOnShopify: true,
    step6LiveOnShopifyAt: true,
    overallStatus: true,
    createdById: true,
    updatedById: true,
    createdAt: true,
    updatedAt: true,
    createdBy: { select: userSummarySelect },
    updatedBy: { select: userSummarySelect },
    // A work order can carry items for multiple articles (see CHANGES.md —
    // multi-article work order creation), and QA approval happens per item,
    // not on the WorkOrder record itself (its own qaStatus field is never
    // updated once items exist). So "this article's" work orders and their
    // real status have to be derived from its own items, not from
    // Article.workOrders (which only covers work orders where this article
    // happens to be the primary owner) or WorkOrder.qaStatus (stale).
    shootWorkOrderItems: {
        select: {
            id: true,
            shootType: true,
            qaStatus: true,
            qaApprovedAt: true,
            workOrder: {
                select: {
                    id: true,
                    workOrderCode: true,
                    category: true,
                    createdAt: true,
                    agency: { select: { id: true, name: true } },
                },
            },
        },
    },
    socialWorkOrderItems: {
        select: {
            id: true,
            qaStatus: true,
            qaApprovedAt: true,
            workOrder: {
                select: {
                    id: true,
                    workOrderCode: true,
                    category: true,
                    createdAt: true,
                    agency: { select: { id: true, name: true } },
                },
            },
        },
    },
    _count: {
        select: { workOrders: true },
    },
};

export function findArticleById(id) {
    return prisma.article.findUnique({
        where: { id },
        select: articleSelect,
    });
}

export function findArticleBySkuCode(skuCode) {
    return prisma.article.findUnique({
        where: { skuCode },
        select: { id: true, skuCode: true },
    });
}

export function listArticles(where = {}) {
    return prisma.article.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { skuCode: 'asc' }],
        select: articleSelect,
    });
}

export function createArticle(data) {
    return prisma.article.create({
        data,
        select: articleSelect,
    });
}

export function updateArticle(id, data) {
    return prisma.article.update({
        where: { id },
        data,
        select: articleSelect,
    });
}

export function deleteArticle(id) {
    return prisma.article.delete({
        where: { id },
        select: { id: true, skuCode: true },
    });
}