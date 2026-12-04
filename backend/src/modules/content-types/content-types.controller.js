import {
    contentTypeIdParamSchema,
    createContentTypeSchema,
    listContentTypesQuerySchema,
    updateContentTypeSchema,
} from './content-types.schema.js';
import {
    createNewContentType,
    getAllContentTypes,
    updateContentTypeById,
} from './content-types.service.js';

function handleError(err, res, next) {
    if (err?.name === 'ZodError') {
        return res.status(400).json({
            error: { code: 'VALIDATION_ERROR', message: 'Invalid request data', details: err.issues },
        });
    }
    if (err?.code === 'P2002') {
        return res.status(409).json({
            error: { code: 'CONFLICT', message: 'Content type key already exists' },
        });
    }
    if (err?.code === 'P2025') {
        return res.status(404).json({
            error: { code: 'NOT_FOUND', message: 'Content type not found' },
        });
    }
    if (err?.statusCode) {
        return res.status(err.statusCode).json({
            error: { code: err.code || 'REQUEST_ERROR', message: err.message },
        });
    }
    return next(err);
}

export async function listContentTypesHandler(req, res, next) {
    try {
        const query = listContentTypesQuerySchema.parse(req.query);
        const contentTypes = await getAllContentTypes(query, req.user);
        return res.status(200).json({ contentTypes });
    } catch (err) {
        return handleError(err, res, next);
    }
}

export async function createContentTypeHandler(req, res, next) {
    try {
        const input = createContentTypeSchema.parse(req.body);
        const contentType = await createNewContentType(input, req.user);
        return res.status(201).json({ contentType });
    } catch (err) {
        return handleError(err, res, next);
    }
}

export async function updateContentTypeHandler(req, res, next) {
    try {
        const { id } = contentTypeIdParamSchema.parse(req.params);
        const input = updateContentTypeSchema.parse(req.body);
        const contentType = await updateContentTypeById(id, input);
        return res.status(200).json({ contentType });
    } catch (err) {
        return handleError(err, res, next);
    }
}