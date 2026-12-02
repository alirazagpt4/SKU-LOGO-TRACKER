import {
    createWorkOrder,
    deleteWorkOrder,
    findAgencySummaryById,
    findArticleSummaryById,
    findWorkOrderByCode,
    findWorkOrderById,
    listWorkOrders,
    updateWorkOrder,
} from './work-orders.repository.js';

function createHttpError(statusCode, code, message) {
    const err = new Error(message);
    err.statusCode = statusCode;
    err.code = code;
    return err;
}

function isAgencyScopedUser(actor) {
    return actor?.role !== 'admin' && Boolean(actor?.agencyId);
}

function assertAgencyAccess(actor, targetAgencyId, message = 'Forbidden: outside your agency scope') {
    if (isAgencyScopedUser(actor) && targetAgencyId !== actor.agencyId) {
        throw createHttpError(403, 'FORBIDDEN', message);
    }
}

function buildQaAuditFields(qaStatus, actorId) {
    if (qaStatus === 'approved') {
        return {
            qaApprovedAt: new Date(),
            qaApprovedById: actorId,
        };
    }
    return {
        qaApprovedAt: null,
        qaApprovedById: null,
    };
}

function buildListWhere(filters, actor) {
    const where = {};

    if (isAgencyScopedUser(actor)) {
        where.agencyId = actor.agencyId;
    } else if (filters.agencyId) {
        where.agencyId = filters.agencyId;
    }

    if (filters.category) {
        where.category = filters.category;
    }

    if (filters.qaStatus) {
        where.qaStatus = filters.qaStatus;
    }

    if (filters.articleId) {
        where.articleId = filters.articleId;
    }

    if (filters.q) {
        where.OR = [
            { workOrderCode: { contains: filters.q, mode: 'insensitive' } },
            { article: { is: { skuCode: { contains: filters.q, mode: 'insensitive' } } } },
            { article: { is: { name: { contains: filters.q, mode: 'insensitive' } } } },
        ];
    }

    return where;
}

export async function getAllWorkOrders(filters, actor) {
    const where = buildListWhere(filters, actor);
    return listWorkOrders(where);
}

export async function getWorkOrderById(id, actor) {
    const workOrder = await findWorkOrderById(id);
    if (!workOrder) {
        throw createHttpError(404, 'NOT_FOUND', 'Work order not found');
    }

    assertAgencyAccess(actor, workOrder.agencyId);
    return workOrder;
}

export async function createNewWorkOrder(input, actor) {
    const existingCode = await findWorkOrderByCode(input.workOrderCode);
    if (existingCode) {
        throw createHttpError(
            409,
            'CONFLICT',
            `Work order with code "${input.workOrderCode}" already exists`,
        );
    }

    const article = await findArticleSummaryById(input.articleId);
    if (!article) {
        throw createHttpError(404, 'NOT_FOUND', 'Referenced article not found');
    }

    const resolvedAgencyId = isAgencyScopedUser(actor)
        ? actor.agencyId
        : input.agencyId;

    if (input.agencyId) {
        assertAgencyAccess(actor, input.agencyId);
    }

    if (!resolvedAgencyId) {
        throw createHttpError(400, 'VALIDATION_ERROR', 'agencyId is required');
    }

    const agency = await findAgencySummaryById(resolvedAgencyId);
    if (!agency) {
        throw createHttpError(404, 'NOT_FOUND', 'Referenced agency not found');
    }

    const qaStatus = input.qaStatus ?? 'pending';
    const qaAudit = buildQaAuditFields(qaStatus, actor.id);

    return createWorkOrder({
        workOrderCode: input.workOrderCode,
        category: input.category,
        articleId: input.articleId,
        agencyId: resolvedAgencyId,
        qaStatus,
        ...qaAudit,
        createdById: actor.id,
    });
}

export async function updateWorkOrderById(id, input, actor) {
    const existing = await findWorkOrderById(id);
    if (!existing) {
        throw createHttpError(404, 'NOT_FOUND', 'Work order not found');
    }

    assertAgencyAccess(actor, existing.agencyId);

    const data = {};

    if (input.category !== undefined) {
        data.category = input.category;
    }

    if (input.agencyId !== undefined) {
        assertAgencyAccess(actor, input.agencyId);
        const agency = await findAgencySummaryById(input.agencyId);
        if (!agency) {
            throw createHttpError(404, 'NOT_FOUND', 'Referenced agency not found');
        }
        data.agencyId = input.agencyId;
    }

    if (input.qaStatus !== undefined) {
        data.qaStatus = input.qaStatus;
        Object.assign(data, buildQaAuditFields(input.qaStatus, actor.id));
    }

    return updateWorkOrder(id, data);
}

export async function removeWorkOrderById(id, actor) {
    const existing = await findWorkOrderById(id);
    if (!existing) {
        throw createHttpError(404, 'NOT_FOUND', 'Work order not found');
    }

    assertAgencyAccess(actor, existing.agencyId);
    return deleteWorkOrder(id);
}