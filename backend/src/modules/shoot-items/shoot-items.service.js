import { prisma } from '../../config/db.js';
import { updateArticleById } from '../articles/articles.service.js';
import {
    findAgencyWithRatesById,
    syncWorkOrderSummary,
} from '../work-orders/work-orders.repository.js';
import {
    buildAgencyRateMaps,
    resolveItemPrice,
} from '../work-orders/work-orders-pricing.js';
import {
    createShootItem,
    deleteShootItem,
    findActiveShootItemLock,
    findArticleGateInfo,
    findShootItemById,
    findWorkOrderForShoot,
    listShootItemsByWorkOrder,
    updateShootItem,
} from './shoot-items.repository.js';

function createHttpError(statusCode, code, message) {
    const err = new Error(message);
    err.statusCode = statusCode;
    err.code = code;
    return err;
}

function assertAgencyAccess(actor, agencyId) {
    if (actor?.role !== 'admin' && actor?.agencyId && actor.agencyId !== agencyId) {
        throw createHttpError(403, 'FORBIDDEN', 'Forbidden: outside your agency scope');
    }
}

function buildShootQaFields(qaStatus, actorId) {
    const now = new Date();
    if (qaStatus === 'approved') {
        return {
            qaStatus: 'approved',
            qaApprovedAt: now,
            qaApprovedById: actorId,
            qaRejectedAt: null,
            qaRejectedById: null,
            qaNote: null,
        };
    }
    if (qaStatus === 'rejected') {
        return {
            qaStatus: 'rejected',
            qaRejectedAt: now,
            qaRejectedById: actorId,
            qaApprovedAt: null,
            qaApprovedById: null,
        };
    }
    if (qaStatus === 'cancelled') {
        return {
            qaStatus: 'cancelled',
            qaApprovedAt: null,
            qaApprovedById: null,
            qaRejectedAt: null,
            qaRejectedById: null,
        };
    }
    return {
        qaStatus: 'pending',
        qaApprovedAt: null,
        qaApprovedById: null,
        qaRejectedAt: null,
        qaRejectedById: null,
        qaNote: null,
    };
}

async function syncArticleStepOnApproval(articleId, shootType, actorId) {
    const stepData =
        shootType === 'web_and_ai_shoot'
            ? { step2WebShootReceived: true, step3AiShootReceived: true }
            : { step2WebShootReceived: true };

    await updateArticleById(articleId, stepData, actorId);
}

export async function getShootItemsForWorkOrder(workOrderId, actor) {
    const wo = await findWorkOrderForShoot(workOrderId);
    if (!wo) {
        throw createHttpError(404, 'NOT_FOUND', 'Work order not found');
    }
    assertAgencyAccess(actor, wo.agencyId);
    return listShootItemsByWorkOrder(workOrderId);
}

export async function addShootItemToWorkOrder(workOrderId, input, actor) {
    const wo = await findWorkOrderForShoot(workOrderId);
    if (!wo) {
        throw createHttpError(404, 'NOT_FOUND', 'Work order not found');
    }
    assertAgencyAccess(actor, wo.agencyId);

    if (wo.category !== 'web_shoot') {
        throw createHttpError(
            400,
            'INVALID_CATEGORY',
            'Shoot items can only be added to web_shoot work orders',
        );
    }

    const article = await findArticleGateInfo(input.articleId);
    if (!article) {
        throw createHttpError(404, 'NOT_FOUND', 'Article not found');
    }
    // if (!article.step1SampleReceived) {
    //     throw createHttpError(
    //         400,
    //         'STEP_1_REQUIRED',
    //         `Article ${article.skuCode} needs Sample Received (Step 1) done before Web & AI Shoot can be requested`,
    //     );
    // }

    const resolvedAgencyId = input.agencyId ?? wo.agencyId;
    if (input.agencyId) {
        assertAgencyAccess(actor, input.agencyId);
    }

    const agency = await findAgencyWithRatesById(resolvedAgencyId);
    if (!agency) {
        throw createHttpError(404, 'NOT_FOUND', 'Referenced agency not found');
    }

    const { shootRateMap } = buildAgencyRateMaps(agency);
    const resolvedPrice = resolveItemPrice({
        rate: shootRateMap.get(input.shootType),
        overridePrice: input.price,
        label: input.shootType || 'Shoot type',
        strict: Boolean(input.strictRates),
    });

    try {
        return await prisma.$transaction(async (tx) => {
            const existingLock = await findActiveShootItemLock(
                input.articleId,
                input.shootType,
                null,
                tx,
            );
            if (existingLock) {
                throw createHttpError(
                    409,
                    'ITEM_LOCKED',
                    `Shoot type "${input.shootType}" is already assigned in an active work order (${existingLock.qaStatus})`,
                );
            }

            const created = await createShootItem(
                {
                    workOrderId,
                    articleId: input.articleId,
                    agencyId: resolvedAgencyId,
                    shootType: input.shootType,
                    size: input.size,
                    color: input.color ?? null,
                    price: resolvedPrice,
                    qaNote: input.qaNote ?? null,
                },
                tx,
            );

            await syncWorkOrderSummary(workOrderId, tx);
            return created;
        });
    } catch (err) {
        if (err?.code === 'P2002') {
            throw createHttpError(
                409,
                'ITEM_LOCKED',
                `Shoot type "${input.shootType}" is already assigned in an active work order`,
            );
        }
        throw err;
    }
}

export async function updateShootItemById(itemId, input, actor) {
    const existing = await findShootItemById(itemId);
    if (!existing) {
        throw createHttpError(404, 'NOT_FOUND', 'Shoot work order item not found');
    }
    assertAgencyAccess(actor, existing.workOrder.agencyId);

    const data = {};

    if (input.articleId !== undefined) {
        const article = await findArticleGateInfo(input.articleId);
        if (!article) {
            throw createHttpError(404, 'NOT_FOUND', 'Article not found');
        }
        // if (!article.step1SampleReceived) {
        //     throw createHttpError(
        //         400,
        //         'STEP_1_REQUIRED',
        //         `Article ${article.skuCode} needs Sample Received (Step 1) done before Web & AI Shoot can be requested`,
        //     );
        // }
        data.articleId = input.articleId;
    }

    let nextAgencyWithRates = null;

    if (input.agencyId !== undefined) {
        assertAgencyAccess(actor, input.agencyId);
        const agency = await findAgencyWithRatesById(input.agencyId);
        if (!agency) {
            throw createHttpError(404, 'NOT_FOUND', 'Referenced agency not found');
        }
        data.agencyId = input.agencyId;
        nextAgencyWithRates = agency;
    }

    if (input.shootType !== undefined) {
        data.shootType = input.shootType;
    }

    const effectiveArticleId = data.articleId ?? existing.articleId;
    const effectiveShootType = data.shootType ?? existing.shootType;
    const nextStatus = input.qaStatus ?? existing.qaStatus;

    if (input.size !== undefined) {
        data.size = input.size;
    }

    if (input.color !== undefined) {
        data.color = input.color;
    }

    if (input.price !== undefined) {
        data.price = input.price;
    } else if (input.agencyId !== undefined || input.shootType !== undefined) {
        const effectiveAgencyId = data.agencyId ?? existing.agencyId;
        const agency = nextAgencyWithRates ?? (await findAgencyWithRatesById(effectiveAgencyId));
        if (agency) {
            const { shootRateMap } = buildAgencyRateMaps(agency);
            data.price = resolveItemPrice({
                rate: shootRateMap.get(effectiveShootType),
                overridePrice: input.preserveManualPrices ? existing.price : null,
                label: effectiveShootType || 'Shoot type',
                strict: Boolean(input.strictRates),
            });
        }
    }

    if (input.qaNote !== undefined) {
        data.qaNote = input.qaNote;
    }

    if (input.qaStatus !== undefined) {
        Object.assign(data, buildShootQaFields(input.qaStatus, actor.id));
    }

    const updated = await prisma.$transaction(async (tx) => {
        if (nextStatus !== 'cancelled') {
            const conflict = await findActiveShootItemLock(
                effectiveArticleId,
                effectiveShootType,
                existing.id,
                tx,
            );
            if (conflict) {
                throw createHttpError(
                    409,
                    'ITEM_LOCKED',
                    `Shoot type "${effectiveShootType}" is already assigned in an active work order (${conflict.qaStatus})`,
                );
            }
        }
        const saved = await updateShootItem(itemId, data, tx);
        await syncWorkOrderSummary(existing.workOrderId, tx);
        return saved;
    });

    if (input.qaStatus === 'approved') {
        await syncArticleStepOnApproval(effectiveArticleId, effectiveShootType, actor.id);
    }

    return updated;
}

export async function removeShootItemById(itemId, actor) {
    const existing = await findShootItemById(itemId);
    if (!existing) {
        throw createHttpError(404, 'NOT_FOUND', 'Shoot work order item not found');
    }
    assertAgencyAccess(actor, existing.workOrder.agencyId);
    return prisma.$transaction(async (tx) => {
        const deleted = await deleteShootItem(itemId, tx);
        await syncWorkOrderSummary(deleted.workOrderId, tx);
        return deleted;
    });
}
