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
                    step2WebShootReceivedAt: true,
                    step3AiShootReceived: true,
                    step3AiShootReceivedAt: true,
                    step6LiveOnShopify: true,
                    step6LiveOnShopifyAt: true,
                },
            },
            agency: {
                select: {
                    id: true,
                    name: true,
                    pocName: true,
                    pocPhone: true,
                },
            },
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
                    qaStatus: true,
                    qaApprovedAt: true,
                    createdAt: true,
                    updatedAt: true,
                    agency: {
                        select: {
                            id: true,
                            name: true,
                            pocName: true,
                            pocPhone: true,
                        },
                    },
                },
            },
        },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
}
