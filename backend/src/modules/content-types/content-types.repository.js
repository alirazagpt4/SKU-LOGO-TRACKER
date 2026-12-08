import { prisma } from '../../config/db.js';

const contentTypeSelect = {
    id: true,
    key: true,
    label: true,
    description: true,
    allowLiveLink: true,
    active: true,
    sortOrder: true,
    createdById: true,
    createdAt: true,
};

export function findContentTypeByLabel(label) {
    return prisma.contentType.findFirst({
        where: { label: { equals: label, mode: 'insensitive' } },
        select: contentTypeSelect,
    });
}

export function listContentTypes({ includeInactive = false } = {}) {
    return prisma.contentType.findMany({
        where: includeInactive ? {} : { active: true },
        select: contentTypeSelect,
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
    });
}

export function findContentTypeById(id) {
    return prisma.contentType.findUnique({
        where: { id },
        select: contentTypeSelect,
    });
}

export function findContentTypeByKey(key) {
    return prisma.contentType.findUnique({
        where: { key },
        select: contentTypeSelect,
    });
}

export function createContentType(data) {
    return prisma.contentType.create({
        data,
        select: contentTypeSelect,
    });
}

export function updateContentType(id, data) {
    return prisma.contentType.update({
        where: { id },
        data,
        select: contentTypeSelect,
    });
}