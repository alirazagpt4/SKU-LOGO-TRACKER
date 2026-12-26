import { prisma } from '../../config/db.js';

const publicUserSelect = {
    id: true,
    username: true,
    email: true,
    name: true,
    role: true,
    active: true,
    agencyId: true,
    createdAt: true,
};

export function findByEmail(email) {
    const normalized = typeof email === 'string' ? email.trim().toLowerCase() : email;
    return prisma.user.findUnique({
        where: { email: normalized },
        select: { id: true, email: true },
    });
}

export function createUser(data) {
    return prisma.user.create({
        data,
        select: publicUserSelect,
    });
}

export function listUsers() {
    return prisma.user.findMany({
        orderBy: { createdAt: 'desc' },
        select: publicUserSelect,
    });
}

export function findUserById(id) {
    return prisma.user.findUnique({
        where: { id },
        select: publicUserSelect,
    });
}

export function updateUserStatus(id, active) {
    return prisma.user.update({
        where: { id },
        data: { active },
        select: publicUserSelect,
    });
}
