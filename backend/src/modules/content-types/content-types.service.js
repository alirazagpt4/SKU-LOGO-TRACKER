import {
    createContentType,
    findContentTypeByKey,
    findContentTypeByLabel,
    findContentTypeById,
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
    const existingKey = await findContentTypeByKey(input.key);
    if (existingKey) {
        throw createHttpError(409, 'CONFLICT', `Content type "${input.key}" already exists`);
    }

    const existingLabel = await findContentTypeByLabel(input.label);
    if (existingLabel) {
        throw createHttpError(409, 'CONFLICT', `A content type named "${input.label}" already exists`);
    }

    return createContentType({
        key: input.key,
        label: input.label,
        description: input.description ?? null,
        allowLiveLink: input.allowLiveLink ?? true,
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

    if (input.label !== undefined && input.label.toLowerCase() !== existing.label.toLowerCase()) {
        const duplicate = await findContentTypeByLabel(input.label);
        if (duplicate && duplicate.id !== id) {
            throw createHttpError(409, 'CONFLICT', `A content type named "${input.label}" already exists`);
        }
    }

    const data = {};
    if (input.label !== undefined) data.label = input.label;
    if (input.description !== undefined) data.description = input.description;
    if (input.allowLiveLink !== undefined) data.allowLiveLink = input.allowLiveLink;
    if (input.sortOrder !== undefined) data.sortOrder = input.sortOrder;
    if (input.active !== undefined) data.active = input.active;

    return updateContentType(id, data);
}