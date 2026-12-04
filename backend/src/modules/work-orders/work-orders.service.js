import {
    createWorkOrder,
    deleteWorkOrder,
    findAgencySummaryById,
    findArticleSummaryById,
    findWorkOrderByCode,
    findWorkOrderById,
    listWorkOrders,
    updateWorkOrderAndArticleStep,
} from './work-orders.repository.js';

import crypto from 'node:crypto';

function generateWorkOrderCode() {
    const code = BigInt('0x' + crypto.randomBytes(4).toString('hex'))
        .toString(36)
        .toUpperCase()
        .padStart(6, '0')
        .slice(-6);
    return `WO-${code}`;
}

async function resolveUniqueWorkOrderCode(providedCode) {
    const trimmed = providedCode?.trim();
    if (trimmed) {
        return trimmed;
    }

    for (let i = 0; i < 5; i++) {
        const candidate = generateWorkOrderCode();
        const existing = await findWorkOrderByCode(candidate);
        if (!existing) {
            return candidate;
        }
    }

    throw new Error('Failed to generate a unique workOrderCode');
}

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

function getArticleApprovalStepUpdate(category, actorId, approvedAt) {
    if (category === 'web_shoot') {
        return {
            step2WebShootReceived: true,
            step2WebShootReceivedAt: approvedAt,
            updatedById: actorId,
        };
    }

    if (category === 'ai_web_shoot') {
        return {
            step3AiShootReceived: true,
            step3AiShootReceivedAt: approvedAt,
            updatedById: actorId,
        };
    }

    return null;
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
    const workOrderCode = await resolveUniqueWorkOrderCode(input.workOrderCode);

    const existingCode = await findWorkOrderByCode(workOrderCode);
    if (existingCode) {
        throw createHttpError(
            409,
            'CONFLICT',
            `Work order with code "${workOrderCode}" already exists`,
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

    const created = await createWorkOrder({
        workOrderCode,
        category: input.category,
        articleId: input.articleId,
        agencyId: resolvedAgencyId,
        qaStatus,
        ...qaAudit,
        createdById: actor.id,
    });

    if (qaStatus === 'approved') {
        const approvedAt = qaAudit.qaApprovedAt ?? new Date();
        const stepUpdate = getArticleApprovalStepUpdate(input.category, actor.id, approvedAt);
        if (stepUpdate) {
            await markArticleStepApproved(input.articleId, stepUpdate);
        }
    }

    return created;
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

    let stepUpdate = null;
    if (input.qaStatus === 'approved') {
        const effectiveCategory = data.category ?? existing.category;
        const approvedAt = data.qaApprovedAt ?? new Date();
        stepUpdate = getArticleApprovalStepUpdate(effectiveCategory, actor.id, approvedAt);
    }

    return updateWorkOrderAndArticleStep(id, data, existing.articleId, stepUpdate);
}

export async function removeWorkOrderById(id, actor) {
    const existing = await findWorkOrderById(id);
    if (!existing) {
        throw createHttpError(404, 'NOT_FOUND', 'Work order not found');
    }

    assertAgencyAccess(actor, existing.agencyId);
    return deleteWorkOrder(id);
}

