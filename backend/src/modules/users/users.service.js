import bcrypt from 'bcryptjs';
import {
    createUser,
    findByEmail,
    findUserById,
    listUsers,
    updateUserStatus,
} from './users.repository.js';

export async function createNewUser(input) {
    const existing = await findByEmail(input.email);
    if (existing) {
        const err = new Error('A user with this email already exists');
        err.statusCode = 409;
        err.code = 'CONFLICT';
        throw err;
    }

    const passwordHash = await bcrypt.hash(input.password, 10);

    return createUser({
        name: input.name,
        email: input.email,
        passwordHash,
        role: input.role,
        active: true,
        agencyId: input.agencyId ?? null,
    });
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