import {
    createAgency,
    findAgencyById,
    findAgencyByName,
    listAgencies,
    updateAgency,
} from './agencies.repository.js';

function createHttpError(statusCode, message) {
    const err = new Error(message);
    err.statusCode = statusCode;
    return err;
}

export async function getAllAgencies(filters = {}) {
    const where = {};

    if (typeof filters.active === 'boolean') {
        where.active = filters.active;
    }

    if (filters.search) {
        where.name = {
            contains: filters.search,
            mode: 'insensitive',
        };
    }

    return listAgencies(where);
}

export async function getAgencyByIdService(id) {
    const agency = await findAgencyById(id);
    if (!agency) {
        throw createHttpError(404, 'Agency not found');
    }
    return agency;
}

export async function createAgencyService(payload) {
    const existing = await findAgencyByName(payload.name);
    if (existing) {
        throw createHttpError(409, 'Agency with this name already exists');
    }

    return createAgency({
        name: payload.name,
        active: payload.active ?? true,
    });
}

export async function updateAgencyService(id, payload) {
    await getAgencyByIdService(id);

    if (payload.name !== undefined) {
        const duplicate = await findAgencyByName(payload.name);
        if (duplicate && duplicate.id !== id) {
            throw createHttpError(409, 'Agency with this name already exists');
        }
    }

    const data = {};
    if (payload.name !== undefined) data.name = payload.name;
    if (payload.active !== undefined) data.active = payload.active;

    return updateAgency(id, data);
}

export async function deleteAgencyService(id) {
    await getAgencyByIdService(id);
    return updateAgency(id, { active: false });
}