import { listTrackedSocialItems } from './social-media-tracker.repository.js';

function isAgencyScopedUser(actor) {
    return actor?.role !== 'admin' && Boolean(actor?.agencyId);
}

function computeStatus(item, allowLiveLink) {
    if (!item) return 'pending';
    if (item.qaStatus === 'cancelled') return 'cancelled';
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

function toMs(value) {
    if (!value) return null;
    const ms = new Date(value).getTime();
    return Number.isFinite(ms) ? ms : null;
}

function isNewerItem(candidate, current) {
    const candidateTime = toMs(candidate?.updatedAt) ?? 0;
    const currentTime = toMs(current?.updatedAt) ?? 0;
    return candidateTime >= currentTime;
}

function computeWorkOrderCompletedAt(wo, columnEntries) {
    const activeEntries = columnEntries.filter(
        ([, cell]) => (cell?.itemId || cell?.status !== 'pending') && cell?.status !== 'cancelled',
    );
    if (activeEntries.length === 0) return null;

    const allDone = activeEntries.every(([, cell]) =>
        cell.status === 'approved' || cell.status === 'live',
    );
    if (!allDone) return null;

    const assignedMs = toMs(wo?.createdAt);
    const candidates = [
        wo?.qaApprovedAt,
        ...activeEntries.map(([, cell]) => cell.liveAt || cell.approvedAt || cell.updatedAt),
    ]
        .map((v) => ({ raw: v, ms: toMs(v) }))
        .filter((x) => x.ms !== null);

    if (candidates.length === 0) return null;

    candidates.sort((a, b) => b.ms - a.ms);
    const latest = candidates[0];

    if (assignedMs !== null && latest.ms < assignedMs) {
        return wo?.createdAt ?? null;
    }

    return latest.raw;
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

        const columnEntries = columns.map((ct) => [
            ct.key,
            toColumn(group.byType[ct.key], Boolean(ct.allowLiveLink)),
        ]);

        return {
            article,
            workOrderId: wo?.id ?? null,
            workOrderCode: wo?.workOrderCode ?? null,
            agency: resolvedAgency,
            assignedAt: wo?.createdAt ?? null,
            completedAt: computeWorkOrderCompletedAt(wo, columnEntries),
            webShoot: resolveBooleanFlag(article, 'step2WebShootReceived'),
            webShootAssignedAt: wo?.createdAt ?? null,
            webShootCompletedAt: article?.step2WebShootReceivedAt ?? null,
            aiShoot: resolveBooleanFlag(article, 'step3AiShootReceived'),
            aiShootAssignedAt: wo?.createdAt ?? null,
            aiShootCompletedAt: article?.step3AiShootReceivedAt ?? null,
            columns: Object.fromEntries(columnEntries),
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
