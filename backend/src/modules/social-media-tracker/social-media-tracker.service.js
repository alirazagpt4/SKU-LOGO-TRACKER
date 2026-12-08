import { listTrackedSocialItems } from './social-media-tracker.repository.js';

function isAgencyScopedUser(actor) {
    return actor?.role !== 'admin' && Boolean(actor?.agencyId);
}

// Status shown to the user. The item's own existence IS the "work started" signal —
// there is no separate production-status field: once an item exists it is "Needs QA"
// until a decision is made.
function computeStatus(item, allowLiveLink) {
    if (!item) return 'pending';
    if (item.qaStatus === 'rejected') return 'rejected';
    if (item.qaStatus === 'pending') return 'needs_qa';
    // approved
    if (allowLiveLink && item.liveAt && item.postLink) return 'live';
    return 'approved';
}

function toColumn(item, allowLiveLink) {
    if (!item) {
        return { status: 'pending', itemId: null, qaNote: null, postLink: null, liveAt: null };
    }
    return {
        status: computeStatus(item, allowLiveLink),
        itemId: item.id,
        qaNote: item.qaNote,
        postLink: item.postLink,
        liveAt: item.liveAt,
        size: item.size,
        color: item.color,
        price: item.price,
    };
}

// Content types fully dynamic (admin-managed): the tracker's columns are the union of
// whichever content types are actually assigned somewhere — never every admin-defined
// type, and never a fixed Reel/Shoot/Story set.
export async function getTrackerRows(actor) {
    const where = isAgencyScopedUser(actor) ? { agencyId: actor.agencyId } : {};
    const items = await listTrackedSocialItems(where);

    const groups = new Map();
    const contentTypesByKey = new Map();

    for (const item of items) {
        const groupKey = `${item.articleId}::${item.workOrderId}`;
        if (!groups.has(groupKey)) {
            groups.set(groupKey, { article: item.article, workOrder: item.workOrder, byType: {} });
        }
        groups.get(groupKey).byType[item.contentType.key] = item;

        if (!contentTypesByKey.has(item.contentType.key)) {
            contentTypesByKey.set(item.contentType.key, item.contentType);
        }
    }

    const columns = Array.from(contentTypesByKey.values()).sort(
        (a, b) => a.sortOrder - b.sortOrder || a.label.localeCompare(b.label),
    );

    const rows = Array.from(groups.values()).map((group) => {
        const row = {
            article: group.article,
            workOrderId: group.workOrder.id,
            workOrderCode: group.workOrder.workOrderCode,
            agency: group.workOrder.agency,
            columns: {},
        };
        for (const ct of columns) {
            row.columns[ct.key] = toColumn(group.byType[ct.key], ct.allowLiveLink);
        }
        return row;
    });

    return {
        columns: columns.map((ct) => ({ key: ct.key, label: ct.label, allowLiveLink: ct.allowLiveLink })),
        rows,
    };
}
