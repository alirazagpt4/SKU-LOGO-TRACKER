import bcrypt from 'bcryptjs';
import { createUser, findByEmail, listUsers } from './users.repository.js';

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