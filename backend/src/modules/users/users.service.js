import bcrypt from 'bcryptjs';
import {
    createUser,
    findByEmail,
    findUserById,
    listUsers,
    updateUserStatus,
} from './users.repository.js';

export async function createNewUser(input) {
    const email = normalizeEmail(input?.email);
    const existing = await findByEmail(email);
    if (existing) {
        const err = new Error('A user with this email already exists');
        err.statusCode = 409;
        err.code = 'CONFLICT';
        throw err;
    }

    const passwordHash = await bcrypt.hash(input.password, 10);
    const username =
        input?.username?.trim().toLowerCase() ||
        email.split('@')[0].replace(/[^a-z0-9._-]/g, '');

    try {
        return await createUser({
            name: input.name?.trim(),
            username,
            email,
            passwordHash,
            role: input.role,
            active: true,
            agencyId: input.agencyId ?? null,
        });
    } catch (err) {
        throw mapPrismaUserError(err);
    }
}


export function getAllUsers() {
    return listUsers();
}

export async function setUserActiveStatus({ targetUserId, active, actorUserId }) {
    if (actorUserId === targetUserId && active === false) {
        const err = new Error('Admins cannot deactivate their own account');
        err.statusCode = 400;
        err.code = 'SELF_DEACTIVATION_NOT_ALLOWED';
        throw err;
    }

    const existing = await findUserById(targetUserId);
    if (!existing) {
        const err = new Error('User not found');
        err.statusCode = 404;
        err.code = 'NOT_FOUND';
        throw err;
    }

    return updateUserStatus(targetUserId, active);
}