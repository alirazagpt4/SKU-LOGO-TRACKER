import {
    createSocialItem,
    deleteSocialItem,
    findActiveContentTypeById,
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

function assertAgencyAccess(actor, agencyId) {
    if (actor?.role !== 'admin' && actor?.agencyId && actor.agencyId !== agencyId) {
        throw createHttpError(403, 'FORBIDDEN', 'Forbidden: outside your agency scope');
    }
}

function buildSocialQaFields(qaStatus, actorId, existing) {
    const now = new Date();
    if (qaStatus === 'approved') {
        return {
            qaStatus: 'approved',
            qaApprovedAt: existing?.qaApprovedAt ?? now,
            qaApprovedById: existing?.qaApprovedById ?? actorId,
            qaRejectedAt: null,
            qaRejectedById: null,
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
    return {
        qaStatus: 'pending',
        qaApprovedAt: null,
        qaApprovedById: null,
        qaRejectedAt: null,
        qaRejectedById: null,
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

    const parsedLiveAt = input.liveAt ? new Date(input.liveAt) : null;
    const effectiveLiveAt = parsedLiveAt ?? (input.postLink ? new Date() : null);

    return createSocialItem({
        workOrderId,
        articleId: input.articleId,
        contentTypeId: input.contentTypeId,
        postLink: input.postLink ?? null,
        liveAt: effectiveLiveAt,
        qaNote: input.qaNote ?? null,
    });
}

export async function updateSocialItemById(itemId, input, actor) {
    const existing = await findSocialItemById(itemId);
    if (!existing) {
        throw createHttpError(404, 'NOT_FOUND', 'Social work order item not found');
    }
    assertAgencyAccess(actor, existing.workOrder.agencyId);

    const data = {};

    if (input.contentTypeId !== undefined) {
        const ct = await findActiveContentTypeById(input.contentTypeId);
        if (!ct) {
            throw createHttpError(404, 'NOT_FOUND', 'Content type not found');
        }
        if (!ct.active) {
            throw createHttpError(400, 'INACTIVE_CONTENT_TYPE', 'Selected content type is inactive');
        }
        data.contentTypeId = input.contentTypeId;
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
        Object.assign(data, buildSocialQaFields(input.qaStatus, actor.id, existing));
    }

    return updateSocialItem(itemId, data);
}

export async function removeSocialItemById(itemId, actor) {
    const existing = await findSocialItemById(itemId);
    if (!existing) {
        throw createHttpError(404, 'NOT_FOUND', 'Social work order item not found');
    }
    assertAgencyAccess(actor, existing.workOrder.agencyId);
    return deleteSocialItem(itemId);
}