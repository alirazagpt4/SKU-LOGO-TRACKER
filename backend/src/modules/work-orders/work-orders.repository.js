import { prisma } from '../../config/db.js';

const workOrderInclude = {
    article: {
        select: {
            id: true,
            skuCode: true,
            name: true,
            vendor: true,
            overallStatus: true,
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
        select: { id: true, skuCode: true, name: true },
    });
}

export function findAgencySummaryById(agencyId) {
    return prisma.agency.findUnique({
        where: { id: agencyId },
        select: { id: true, name: true },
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