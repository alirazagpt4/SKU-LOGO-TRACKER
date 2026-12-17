import { prisma } from '../../config/db.js';

export const agencySelect = {
    id: true,
    name: true,
    pocName: true,
    pocPhone: true,
    active: true,
    createdAt: true,
    _count: {
        select: {
            workOrders: true,
            users: true,
        },
    },
    shootRates: {
        orderBy: { shootType: 'asc' },
        select: {
            id: true,
            shootType: true,
            enabled: true,
            price: true,
        },
    },
    contentRates: {
        select: {
            id: true,
            contentTypeId: true,
            enabled: true,
            price: true,
            contentType: {
                select: {
                    id: true,
                    key: true,
                    label: true,
                    allowLiveLink: true,
                    sortOrder: true,
                    active: true,
                },
            },
        },
    },
};

export function listAgencies(where = {}) {
    return prisma.agency.findMany({
        where,
        orderBy: [{ active: 'desc' }, { name: 'asc' }],
        select: agencySelect,
    });
}

export function findAgencyById(id) {
    return prisma.agency.findUnique({
        where: { id },
        select: agencySelect,
    });
}

export function findAgencyByName(name) {
    return prisma.agency.findUnique({
        where: { name },
        select: { id: true, name: true, pocName: true, pocPhone: true, active: true },
    });
}

export function listActiveContentTypes() {
    return prisma.contentType.findMany({
        where: { active: true },
        orderBy: [{ sortOrder: 'asc' }, { label: 'asc' }],
    });
}

export async function upsertAgencyPriceList(tx, agencyId, shootRates = [], contentRates = []) {
    for (const rate of shootRates) {
        await tx.agencyShootRate.upsert({
            where: {
                agencyId_shootType: {
                    agencyId,
                    shootType: rate.shootType,
                },
            },
            create: {
                agencyId,
                shootType: rate.shootType,
                enabled: rate.enabled,
                price: rate.price,
            },
            update: {
                enabled: rate.enabled,
                price: rate.price,
            },
        });
    }

    for (const rate of contentRates) {
        await tx.agencyContentRate.upsert({
            where: {
                agencyId_contentTypeId: {
                    agencyId,
                    contentTypeId: rate.contentTypeId,
                },
            },
            create: {
                agencyId,
                contentTypeId: rate.contentTypeId,
                enabled: rate.enabled,
                price: rate.price,
            },
            update: {
                enabled: rate.enabled,
                price: rate.price,
            },
        });
    }
}

export function createAgency(data, { shootRates = [], contentRates = [] } = {}) {
    return prisma.$transaction(async (tx) => {
        const created = await tx.agency.create({
            data,
            select: { id: true },
        });

        await upsertAgencyPriceList(tx, created.id, shootRates, contentRates);

        return tx.agency.findUnique({
            where: { id: created.id },
            select: agencySelect,
        });
    });
}

export function updateAgency(id, data, { shootRates, contentRates } = {}) {
    return prisma.$transaction(async (tx) => {
        if (data && Object.keys(data).length > 0) {
            await tx.agency.update({
                where: { id },
                data,
            });
        }

        if (Array.isArray(shootRates) || Array.isArray(contentRates)) {
            await upsertAgencyPriceList(
                tx,
                id,
                Array.isArray(shootRates) ? shootRates : [],
                Array.isArray(contentRates) ? contentRates : [],
            );
        }

        return tx.agency.findUnique({
            where: { id },
            select: agencySelect,
        });
    });
}
