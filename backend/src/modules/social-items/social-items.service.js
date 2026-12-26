import { prisma } from '../../config/db.js';
import {
    findAgencyWithRatesById,
    syncWorkOrderSummary,
} from '../work-orders/work-orders.repository.js';
import {
    buildAgencyRateMaps,
    resolveItemPrice,
} from '../work-orders/work-orders-pricing.js';
import {
    createSocialItem,
    deleteSocialItem,
    findActiveContentTypeById,
    findActiveSocialItemLock,
    findArticleGateInfo,
    findSocialItemById,
    findWorkOrderForSocial,
    listSocialItemsByWorkOrder,
    updateSocialItem,
} from './social-items.repository.js';

function createHttpError(statusCode, code, message) {
    const err = new Error(message);
    err.statusCode = statusCode;
    err.code = code;
    return err;
}

function normalizePositiveQty(value, label = 'qty') {
    if (value === undefined || value === null || value === '') return 1;
    const parsed = Number(value);
    if (!Number.isInteger(parsed) || parsed < 1) {
        throw createHttpError(400, 'VALIDATION_ERROR', `${label} must be a positive integer`);
    }
    return parsed;
}

function assertAgencyAccess(actor, agencyId) {
    if (actor?.role !== 'admin' && actor?.agencyId && actor.agencyId !== agencyId) {
        throw createHttpError(403, 'FORBIDDEN', 'Forbidden: outside your agency scope');
    }
}

function buildSocialQaFields(qaStatus, actorId) {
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

export async function getSocialItemsForWorkOrder(workOrderId, actor) {
    const wo = await findWorkOrderForSocial(workOrderId);
    if (!wo) {
        throw createHttpError(404, 'NOT_FOUND', 'Work order not found');
    }
    assertAgencyAccess(actor, wo.agencyId);
    return listSocialItemsByWorkOrder(workOrderId);
}

export async function addSocialItemToWorkOrder(workOrderId, input, actor) {
    const wo = await findWorkOrderForSocial(workOrderId);
    if (!wo) {
        throw createHttpError(404, 'NOT_FOUND', 'Work order not found');
    }
    assertAgencyAccess(actor, wo.agencyId);

    if (wo.category !== 'social_media') {
        throw createHttpError(
            400,
            'INVALID_CATEGORY',
            'Social items can only be added to social_media work orders',
        );
    }

    const article = await findArticleGateInfo(input.articleId);
    if (!article) {
        throw createHttpError(404, 'NOT_FOUND', 'Article not found');
    }
    if (!article.step6LiveOnShopify) {
        throw createHttpError(
            400,
            'STEP_6_REQUIRED',
            `Article ${article.skuCode} is not live on Shopify (Step 6 incomplete)`,
        );
    }

    const contentType = await findActiveContentTypeById(input.contentTypeId);
    if (!contentType) {
        throw createHttpError(404, 'NOT_FOUND', 'Content type not found');
    }
    if (!contentType.active) {
        throw createHttpError(400, 'INACTIVE_CONTENT_TYPE', 'Selected content type is inactive');
    }

    const resolvedAgencyId = input.agencyId ?? wo.agencyId;
    if (input.agencyId) {
        assertAgencyAccess(actor, input.agencyId);
    }

    const agency = await findAgencyWithRatesById(resolvedAgencyId);
    if (!agency) {
        throw createHttpError(404, 'NOT_FOUND', 'Referenced agency not found');
    }

    const { contentRateMap } = buildAgencyRateMaps(agency);
    const resolvedPrice = resolveItemPrice({
        rate: contentRateMap.get(input.contentTypeId),
        overridePrice: input.price,
        label: contentType.label || 'Content type',
        strict: Boolean(input.strictRates),
    });

    const normalizedQty = normalizePositiveQty(input.qty, 'qty');

    const parsedLiveAt = input.liveAt ? new Date(input.liveAt) : null;
    const effectiveLiveAt = parsedLiveAt ?? (input.postLink ? new Date() : null);

    if (effectiveLiveAt && !input.postLink) {
        throw createHttpError(400, 'LIVE_LINK_REQUIRED', 'A post link is required to mark a content type live');
    }

    try {
        return await prisma.$transaction(async (tx) => {
            const existingLock = await findActiveSocialItemLock(
                input.articleId,
                input.contentTypeId,
                null,
                tx,
            );
            if (existingLock) {
                throw createHttpError(
                    409,
                    'ITEM_LOCKED',
                    `Content type "${contentType.label || contentType.key}" is already assigned in an active work order (${existingLock.qaStatus})`,
                );
            }

            const created = await createSocialItem(
                {
                    workOrderId,
                    articleId: input.articleId,
                    contentTypeId: input.contentTypeId,
                    agencyId: resolvedAgencyId,
                    size: input.size,
                    color: input.color ?? null,
                    qty: normalizedQty,
                    price: resolvedPrice,
                    postLink: input.postLink ?? null,
                    liveAt: effectiveLiveAt,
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
                `Content type "${contentType.label || contentType.key}" is already assigned in an active work order`,
            );
        }
        throw err;
    }
}

export async function updateSocialItemById(itemId, input, actor) {
    const existing = await findSocialItemById(itemId);
    if (!existing) {
        throw createHttpError(404, 'NOT_FOUND', 'Social work order item not found');
    }
    assertAgencyAccess(actor, existing.workOrder.agencyId);

    const data = {};

    if (input.articleId !== undefined) {
        const article = await findArticleGateInfo(input.articleId);
        if (!article) {
            throw createHttpError(404, 'NOT_FOUND', 'Article not found');
        }
        if (!article.step6LiveOnShopify) {
            throw createHttpError(
                400,
                'STEP_6_REQUIRED',
                `Article ${article.skuCode} is not live on Shopify (Step 6 incomplete)`,
            );
        }
        data.articleId = input.articleId;
    }

    let nextAgencyWithRates = null;
    let nextContentType = null;

    if (input.agencyId !== undefined) {
        assertAgencyAccess(actor, input.agencyId);
        const agency = await findAgencyWithRatesById(input.agencyId);
        if (!agency) {
            throw createHttpError(404, 'NOT_FOUND', 'Referenced agency not found');
        }
        data.agencyId = input.agencyId;
        nextAgencyWithRates = agency;
    }

    if (input.contentTypeId !== undefined) {
        const ct = await findActiveContentTypeById(input.contentTypeId);
        if (!ct) {
            throw createHttpError(404, 'NOT_FOUND', 'Content type not found');
        }
        if (!ct.active) {
            throw createHttpError(400, 'INACTIVE_CONTENT_TYPE', 'Selected content type is inactive');
        }
        data.contentTypeId = input.contentTypeId;
        nextContentType = ct;
    }

    const effectiveArticleId = data.articleId ?? existing.articleId;
    const effectiveContentTypeId = data.contentTypeId ?? existing.contentTypeId;
    const nextStatus = input.qaStatus ?? existing.qaStatus;

    if (input.size !== undefined) {
        data.size = input.size;
    }

    if (input.color !== undefined) {
        data.color = input.color;
    }

    if (input.qty !== undefined) {
        data.qty = normalizePositiveQty(input.qty, 'qty');
    }

    if (input.price !== undefined) {
        data.price = input.price;
    } else if (input.agencyId !== undefined || input.contentTypeId !== undefined) {
        const effectiveAgencyId = data.agencyId ?? existing.agencyId;
        const agency = nextAgencyWithRates ?? (await findAgencyWithRatesById(effectiveAgencyId));
        if (agency) {
            const { contentRateMap } = buildAgencyRateMaps(agency);
            data.price = resolveItemPrice({
                rate: contentRateMap.get(effectiveContentTypeId),
                overridePrice: input.preserveManualPrices ? existing.price : null,
                label: nextContentType?.label || existing.contentType?.label || 'Content type',
                strict: Boolean(input.strictRates),
            });
        }
    }

    if (input.qaNote !== undefined) {
        data.qaNote = input.qaNote;
    }

    if (input.postLink !== undefined) {
        data.postLink = input.postLink;
        if (input.postLink && input.liveAt === undefined && !existing.liveAt) {
            data.liveAt = new Date();
        } else if (!input.postLink && input.liveAt === undefined) {
            data.liveAt = null;
        }
    }

    if (input.liveAt !== undefined) {
        data.liveAt = input.liveAt ? new Date(input.liveAt) : null;
    }

    if (input.qaStatus !== undefined) {
        Object.assign(data, buildSocialQaFields(input.qaStatus, actor.id));
    }

    const effectiveLiveAt = data.liveAt !== undefined ? data.liveAt : existing.liveAt;
    const effectivePostLink = data.postLink !== undefined ? data.postLink : existing.postLink;
    if (effectiveLiveAt && !effectivePostLink) {
        throw createHttpError(400, 'LIVE_LINK_REQUIRED', 'A post link is required to mark a content type live');
    }

    return prisma.$transaction(async (tx) => {
        if (nextStatus !== 'cancelled') {
            const conflict = await findActiveSocialItemLock(
                effectiveArticleId,
                effectiveContentTypeId,
                existing.id,
                tx,
            );
            if (conflict) {
                throw createHttpError(
                    409,
                    'ITEM_LOCKED',
                    `Content type is already assigned in an active work order (${conflict.qaStatus})`,
                );
            }
        }
        const saved = await updateSocialItem(itemId, data, tx);
        await syncWorkOrderSummary(existing.workOrderId, tx);
        return saved;
    });
}

export async function removeSocialItemById(itemId, actor) {
    const existing = await findSocialItemById(itemId);
    if (!existing) {
        throw createHttpError(404, 'NOT_FOUND', 'Social work order item not found');
    }
    assertAgencyAccess(actor, existing.workOrder.agencyId);
    return prisma.$transaction(async (tx) => {
        const deleted = await deleteSocialItem(itemId, tx);
        await syncWorkOrderSummary(deleted.workOrderId, tx);
        return deleted;
    });
}
