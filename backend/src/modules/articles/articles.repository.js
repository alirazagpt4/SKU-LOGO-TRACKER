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