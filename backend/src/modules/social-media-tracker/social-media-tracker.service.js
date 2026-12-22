import { listTrackedSocialItems } from './social-media-tracker.repository.js';

function isAgencyScopedUser(actor) {
    return actor?.role !== 'admin' && Boolean(actor?.agencyId);
}

function computeStatus(item, allowLiveLink) {
    if (!item) return 'pending';
    if (item.qaStatus === 'rejected') return 'rejected';
    if (item.qaStatus === 'pending') return 'needs_qa';
    if (allowLiveLink && item.liveAt && item.postLink) return 'live';
    return 'approved';
}

function toColumn(item, allowLiveLink) {
    if (!item) {
        return {
            status: 'pending',
            itemId: null,
            qaNote: null,
            postLink: null,
            liveAt: null,
            submittedAt: null,
            approvedAt: null,
            rejectedAt: null,
            updatedAt: null,
            size: null,
            color: null,
            price: null,
        };
    }

    return {
        status: computeStatus(item, allowLiveLink),
        itemId: item.id,
        qaNote: item.qaNote ?? null,
        postLink: item.postLink ?? null,
        liveAt: item.liveAt ?? null,
        submittedAt: item.createdAt ?? null,
        approvedAt: item.qaApprovedAt ?? null,
        rejectedAt: item.qaRejectedAt ?? null,
        updatedAt: item.updatedAt ?? null,
        size: item.size ?? null,
        color: item.color ?? null,
        price: item.price ?? null,
    };
}

function resolveBooleanFlag(obj, fieldName) {
    const val = obj?.[fieldName];
    return typeof val === 'boolean' ? val : null;
}

function isNewerItem(candidate, current) {
    const candidateTime = candidate?.updatedAt ? new Date(candidate.updatedAt).getTime() : 0;
    const currentTime = current?.updatedAt ? new Date(current.updatedAt).getTime() : 0;
    return candidateTime >= currentTime;
}

export async function getTrackerRows(actor) {
    const where = isAgencyScopedUser(actor)
        ? {
            OR: [
                { agencyId: actor.agencyId },
                { workOrder: { agencyId: actor.agencyId } },
            ],
        }
        : {};

    const items = await listTrackedSocialItems(where);

    const groups = new Map();
    const contentTypesByKey = new Map();

    for (const item of items) {
        const ctKey = item?.contentType?.key;
        if (!item?.articleId || !item?.workOrderId || !ctKey) continue;

        const groupKey = `${item.articleId}::${item.workOrderId}`;
        if (!groups.has(groupKey)) {
            groups.set(groupKey, {
                article: item.article ?? null,
                workOrder: item.workOrder ?? null,
                agency: item.agency ?? null,
                byType: {},
            });
        }

        const group = groups.get(groupKey);
        if (!group.agency && item.agency) {
            group.agency = item.agency;
        }

        if (!group.byType[ctKey] || isNewerItem(item, group.byType[ctKey])) {
            group.byType[ctKey] = item;
        }

        if (!contentTypesByKey.has(ctKey)) {
            contentTypesByKey.set(ctKey, item.contentType);
        }
    }

    const columns = Array.from(contentTypesByKey.values()).sort((a, b) => {
        const orderA = Number.isFinite(Number(a?.sortOrder)) ? Number(a.sortOrder) : Number.MAX_SAFE_INTEGER;
        const orderB = Number.isFinite(Number(b?.sortOrder)) ? Number(b.sortOrder) : Number.MAX_SAFE_INTEGER;
        return orderA - orderB || String(a?.label || '').localeCompare(String(b?.label || ''));
    });

    const rows = Array.from(groups.values()).map((group) => {
        const wo = group.workOrder ?? null;
        const article = group.article ?? null;
        const resolvedAgency = wo?.agency ?? group.agency ?? null;

        return {
            article,
            workOrderId: wo?.id ?? null,
            workOrderCode: wo?.workOrderCode ?? null,
            agency: resolvedAgency,
            assignedAt: wo?.createdAt ?? null,
            completedAt: wo?.qaApprovedAt ?? null,
            webShoot: resolveBooleanFlag(article, 'step2WebShootReceived'),
            webShootAssignedAt: wo?.createdAt ?? null,
            webShootCompletedAt: article?.step2WebShootReceivedAt ?? null,
            aiShoot: resolveBooleanFlag(article, 'step3AiShootReceived'),
            aiShootAssignedAt: wo?.createdAt ?? null,
            aiShootCompletedAt: article?.step3AiShootReceivedAt ?? null,
            columns: Object.fromEntries(
                columns.map((ct) => [ct.key, toColumn(group.byType[ct.key], Boolean(ct.allowLiveLink))])
            ),
        };
    });

    return {
        columns: columns.map((ct) => ({
            key: ct.key,
            label: ct.label,
            allowLiveLink: Boolean(ct.allowLiveLink),
        })),
        rows,
    };
}
