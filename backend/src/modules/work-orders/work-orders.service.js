import crypto from 'node:crypto';
import { prisma } from '../../config/db.js';
import {
    deleteWorkOrder,
    findActiveShootItemLock,
    findActiveSocialItemLock,
    findAgencyWithRatesById,
    findArticleSummaryById,
    findWorkOrderByCode,
    findWorkOrderById,
    listShootEligibleArticles,
    listSocialEligibleArticles,
    listWorkOrders,
    syncWorkOrderSummary,
    updateWorkOrderAndArticleStep,
    workOrderInclude,
} from './work-orders.repository.js';

function generateWorkOrderCode() {
    const code = BigInt('0x' + crypto.randomBytes(4).toString('hex'))
        .toString(36)
        .toUpperCase()
        .padStart(6, '0')
        .slice(-6);
    return `WO-${code}`;
}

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

async function resolveUniqueWorkOrderCode(providedCode) {
    const trimmed = typeof providedCode === 'string' ? providedCode.trim().toUpperCase() : '';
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

    throw createHttpError(409, 'CONFLICT', 'Failed to generate a unique workOrderCode');
}

function isAgencyScopedUser(actor) {
    return actor?.role !== 'admin' && Boolean(actor?.agencyId);
}

function assertAgencyAccess(actor, targetAgencyId, message = 'Forbidden: outside your agency scope') {
    if (isAgencyScopedUser(actor) && targetAgencyId !== actor.agencyId) {
        throw createHttpError(403, 'FORBIDDEN', message);
    }
}

function assertStepsReadyForSocial(category, article) {
    if (category === 'social_media' && !article.step6LiveOnShopify) {
        throw createHttpError(
            400,
            'STEP_6_REQUIRED',
            `Article ${article.skuCode} must be live on Shopify (Step 6) for social_media work orders`,
        );
    }
}

function assertStepsReadyForShoot(category, article) {
    // if (category === 'web_shoot' && !article.step1SampleReceived) {
    //     throw createHttpError(
    //         400,
    //         'STEP_1_REQUIRED',
    //         `Article ${article.skuCode} needs Sample Received (Step 1) done before a web_shoot work order`,
    //     );
    // }
}

function assertEligibility(category, article) {
    assertStepsReadyForSocial(category, article);
    assertStepsReadyForShoot(category, article);
}

function buildQaAuditFields(qaStatus, actorId) {
    if (qaStatus === 'approved') {
        return {
            qaApprovedAt: new Date(),
            ...(actorId ? { qaApprovedById: actorId } : {}),
        };
    }
    return {
        qaApprovedAt: null,
    };
}

function buildAgencyRateMaps(agency) {
    const shootRateMap = new Map(
        (agency?.shootRates || []).map((rate) => [rate.shootType, rate]),
    );
    const contentRateMap = new Map(
        (agency?.contentRates || []).map((rate) => [rate.contentTypeId, rate]),
    );
    return { shootRateMap, contentRateMap };
}

function resolveItemPrice({ rate, overridePrice, label, strict = false }) {
    const hasEnabledCardPrice =
        rate?.enabled && rate.price !== null && rate.price !== undefined;

    if (hasEnabledCardPrice) {
        return Number(rate.price);
    }

    if (strict) {
        throw createHttpError(
            400,
            'RATE_DISABLED',
            `${label} is not enabled on this agency's rate card`,
        );
    }

    if (overridePrice === undefined || overridePrice === null || overridePrice === '') {
        return null;
    }

    const parsed = Number(overridePrice);
    if (!Number.isFinite(parsed) || parsed < 0) {
        throw createHttpError(400, 'VALIDATION_ERROR', `Invalid price for ${label}`);
    }

    return parsed;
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

function resolveTargetAgencyId(actor, agencyId) {
    if (agencyId) {
        assertAgencyAccess(actor, agencyId);
    }
    return isAgencyScopedUser(actor) ? actor.agencyId : agencyId || null;
}

export async function getSocialEligibleArticles(q, actor = null, agencyId = null) {
    const trimmed = q?.trim() || '';
    const resolvedAgencyId = resolveTargetAgencyId(actor, agencyId);
    return listSocialEligibleArticles(trimmed, { agencyId: resolvedAgencyId });
}

export async function getShootEligibleArticles(q, actor = null, agencyId = null) {
    const trimmed = q?.trim() || '';
    const resolvedAgencyId = resolveTargetAgencyId(actor, agencyId);
    return listShootEligibleArticles(trimmed, { agencyId: resolvedAgencyId });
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

function assertNoDuplicatePairs(items, getKey, label) {
    const seen = new Set();
    for (const item of items) {
        const key = getKey(item);
        if (seen.has(key)) {
            throw createHttpError(409, 'ITEM_LOCKED', `Duplicate ${label} in request`);
        }
        seen.add(key);
    }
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

    assertEligibility(input.category, article);

    const resolvedAgencyId = resolveTargetAgencyId(actor, input.agencyId);
    if (!resolvedAgencyId) {
        throw createHttpError(400, 'VALIDATION_ERROR', 'agencyId is required');
    }

    const agency = await findAgencyWithRatesById(resolvedAgencyId);
    if (!agency) {
        throw createHttpError(404, 'NOT_FOUND', 'Referenced agency not found');
    }

    const { shootRateMap, contentRateMap } = buildAgencyRateMaps(agency);
    const strictRates = Boolean(input.strictRates);

    const socialCreate = Array.isArray(input.socialItems) && input.socialItems.length > 0
        ? input.socialItems.map((item) => ({
            articleId: item.articleId || input.articleId,
            contentTypeId: item.contentTypeId,
            agencyId: resolvedAgencyId,
            size: item.size ?? null,
            color: item.color ?? null,
            qty: normalizePositiveQty(item.qty, 'qty'),
            postLink: item.postLink ?? null,
            price: resolveItemPrice({
                rate: contentRateMap.get(item.contentTypeId),
                overridePrice: item.price,
                label: 'Content type',
                strict: strictRates,
            }),
        }))
        : undefined;

    const shootCreate = Array.isArray(input.shootItems) && input.shootItems.length > 0
        ? input.shootItems.map((item) => ({
            articleId: item.articleId || input.articleId,
            agencyId: resolvedAgencyId,
            shootType: item.shootType,
            size: item.size ?? null,
            color: item.color ?? null,
            price: resolveItemPrice({
                rate: shootRateMap.get(item.shootType),
                overridePrice: item.price,
                label: item.shootType || 'Shoot type',
                strict: strictRates,
            }),
        }))
        : undefined;

    const initialTotalAmount =
        input.category === 'web_shoot'
            ? (shootCreate || []).reduce((sum, it) => sum + (Number(it.price) || 0), 0)
            : (socialCreate || []).reduce(
                (sum, it) => sum + (Number(it.price) || 0) * (Number(it.qty) || 1),
                0,
            );

    if (socialCreate) {
        assertNoDuplicatePairs(
            socialCreate,
            (it) => `${it.articleId}:${it.contentTypeId}`,
            'content type',
        );
    }
    if (shootCreate) {
        assertNoDuplicatePairs(
            shootCreate,
            (it) => `${it.articleId}:${it.shootType}`,
            'shoot type',
        );
    }

    const qaStatus = input.qaStatus ?? 'pending';
    const qaAudit = buildQaAuditFields(qaStatus, actor.id);

    try {
        return await prisma.$transaction(async (tx) => {
            if (socialCreate) {
                for (const item of socialCreate) {
                    const lock = await findActiveSocialItemLock(
                        item.articleId,
                        item.contentTypeId,
                        tx,
                    );
                    if (lock) {
                        throw createHttpError(
                            409,
                            'ITEM_LOCKED',
                            `Content type is already assigned in an active work order (${lock.qaStatus})`,
                        );
                    }
                }
            }

            if (shootCreate) {
                for (const item of shootCreate) {
                    const lock = await findActiveShootItemLock(
                        item.articleId,
                        item.shootType,
                        tx,
                    );
                    if (lock) {
                        throw createHttpError(
                            409,
                            'ITEM_LOCKED',
                            `Shoot type "${item.shootType}" is already assigned in an active work order (${lock.qaStatus})`,
                        );
                    }
                }
            }

            const created = await tx.workOrder.create({
                data: {
                    workOrderCode,
                    category: input.category,
                    articleId: input.articleId,
                    agencyId: resolvedAgencyId,
                    totalAmount: initialTotalAmount,
                    qaStatus,
                    ...qaAudit,
                    createdById: actor.id,
                    ...(socialCreate ? { socialItems: { create: socialCreate } } : {}),
                    ...(shootCreate ? { shootItems: { create: shootCreate } } : {}),
                },
                include: workOrderInclude,
            });

            return syncWorkOrderSummary(created.id, tx);
        });
    } catch (err) {
        if (err?.code === 'P2002') {
            const target = Array.isArray(err?.meta?.target)
                ? err.meta.target.join(',')
                : String(err?.meta?.target || '');
            if (target.includes('content_type') || target.includes('shoot_type')) {
                throw createHttpError(
                    409,
                    'ITEM_LOCKED',
                    'Item is already assigned in an active work order',
                );
            }
            throw createHttpError(
                409,
                'CONFLICT',
                `Work order with code "${workOrderCode}" already exists`,
            );
        }
        throw err;
    }
}


export async function updateWorkOrderById(id, input, actor) {
    const existing = await findWorkOrderById(id);
    if (!existing) {
        throw createHttpError(404, 'NOT_FOUND', 'Work order not found');
    }

    assertAgencyAccess(actor, existing.agencyId);

    const effectiveCategory = input.category ?? existing.category;
    const article = await findArticleSummaryById(existing.articleId);
    if (article) {
        assertEligibility(effectiveCategory, article);
    }

    const data = {};
    let nextAgencyWithRates = null;

    if (input.category !== undefined) {
        data.category = input.category;
    }

    if (input.agencyId !== undefined) {
        assertAgencyAccess(actor, input.agencyId);
        const agency = await findAgencyWithRatesById(input.agencyId);
        if (!agency) {
            throw createHttpError(404, 'NOT_FOUND', 'Referenced agency not found');
        }
        data.agencyId = input.agencyId;
        nextAgencyWithRates = agency;
    }

    if (input.qaStatus !== undefined) {
        data.qaStatus = input.qaStatus;
        Object.assign(data, buildQaAuditFields(input.qaStatus, actor.id));
    }

    const agencyChanged =
        input.agencyId !== undefined && input.agencyId !== existing.agencyId;

    if (!agencyChanged) {
        return updateWorkOrderAndArticleStep(id, data, existing.articleId, null);
    }

    const { shootRateMap, contentRateMap } = buildAgencyRateMaps(nextAgencyWithRates);
    const strictRates = Boolean(input.strictRates);

    return prisma.$transaction(async (tx) => {
        await tx.workOrder.update({
            where: { id },
            data,
        });

        for (const item of existing.socialItems || []) {
            if (item.qaStatus === 'cancelled') continue;
            const nextPrice = resolveItemPrice({
                rate: contentRateMap.get(item.contentTypeId),
                overridePrice: input.preserveManualPrices ? item.price : null,
                label: item.contentType?.label || 'Content type',
                strict: strictRates,
            });
            await tx.socialWorkOrderItem.update({
                where: { id: item.id },
                data: {
                    agencyId: input.agencyId,
                    price: nextPrice,
                },
            });
        }

        for (const item of existing.shootItems || []) {
            if (item.qaStatus === 'cancelled') continue;
            const nextPrice = resolveItemPrice({
                rate: shootRateMap.get(item.shootType),
                overridePrice: input.preserveManualPrices ? item.price : null,
                label: item.shootType || 'Shoot type',
                strict: strictRates,
            });
            await tx.shootWorkOrderItem.update({
                where: { id: item.id },
                data: {
                    agencyId: input.agencyId,
                    price: nextPrice,
                },
            });
        }

        return syncWorkOrderSummary(id, tx);
    });
}

export async function removeWorkOrderById(id, actor) {
    const existing = await findWorkOrderById(id);
    if (!existing) {
        throw createHttpError(404, 'NOT_FOUND', 'Work order not found');
    }

    assertAgencyAccess(actor, existing.agencyId);
    return deleteWorkOrder(id);
}
