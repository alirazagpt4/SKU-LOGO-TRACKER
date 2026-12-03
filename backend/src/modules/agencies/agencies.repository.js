import { prisma } from '../../config/db.js';

export const agencySelect = {
    id: true,
    name: true,
    active: true,
    createdAt: true,
    _count: {
        select: {
            workOrders: true,
            users: true,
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
        select: { id: true, name: true, active: true },
    });
}

export function createAgency(data) {
    return prisma.agency.create({
        data,
        select: agencySelect,
    });
}

export function updateAgency(id, data) {
    return prisma.agency.update({
        where: { id },
        data,
        select: agencySelect,
    });
}