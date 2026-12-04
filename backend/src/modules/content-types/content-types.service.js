import {
    createContentType,
    findContentTypeById,
    findContentTypeByKey,
    listContentTypes,
    updateContentType,
} from './content-types.repository.js';

function createHttpError(statusCode, code, message) {
    const err = new Error(message);
    err.statusCode = statusCode;
    err.code = code;
    return err;
}

export async function getAllContentTypes(query, actor) {
    const includeInactive = query.includeInactive && actor?.role === 'admin';
    return listContentTypes({ includeInactive });
}

export async function createNewContentType(input, actor) {
    const existing = await findContentTypeByKey(input.key);
    if (existing) {
        throw createHttpError(409, 'CONFLICT', `Content type "${input.key}" already exists`);
    }

    return createContentType({
        key: input.key,
        label: input.label,
        sortOrder: input.sortOrder ?? 0,
        active: input.active ?? true,
        createdById: actor.id,
    });
}

export async function updateContentTypeById(id, input) {
    const existing = await findContentTypeById(id);
    if (!existing) {
        throw createHttpError(404, 'NOT_FOUND', 'Content type not found');
    }

    const data = {};
    if (input.label !== undefined) data.label = input.label;
    if (input.sortOrder !== undefined) data.sortOrder = input.sortOrder;
    if (input.active !== undefined) data.active = input.active;

    return updateContentType(id, data);
}