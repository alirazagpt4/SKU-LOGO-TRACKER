import { prisma } from '../../config/db.js';

export function listTrackedSocialItems(where = {}) {
    return prisma.socialWorkOrderItem.findMany({
        where,
        include: {
            article: {
                select: {
                    id: true,
                    skuCode: true,
                    name: true,
                    step2WebShootReceived: true,
                    step3AiShootReceived: true,
                },
            },
            agency: { select: { id: true, name: true } },
            contentType: {
                select: {
                    id: true,
                    key: true,
                    label: true,
                    allowLiveLink: true,
                    sortOrder: true,
                },
            },
            workOrder: {
                select: {
                    id: true,
                    workOrderCode: true,
                    agencyId: true,
                    agency: { select: { id: true, name: true } },
                },
            },
        },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
}
