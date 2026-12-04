import {
    createSocialItemSchema,
    socialItemIdParamSchema,
    updateSocialItemSchema,
    workOrderIdParamSchema,
} from './social-items.schema.js';
import {
    addSocialItemToWorkOrder,
    getSocialItemsForWorkOrder,
    removeSocialItemById,
    updateSocialItemById,
} from './social-items.service.js';

function handleError(err, res, next) {
    if (err?.name === 'ZodError') {
        return res.status(400).json({
            error: { code: 'VALIDATION_ERROR', message: 'Invalid request data', details: err.issues },
        });
    }
    if (err?.code === 'P2002') {
        return res.status(409).json({
            error: {
                code: 'CONFLICT',
                message: 'This article and content type is already assigned to the work order',
            },
        });
    }
    if (err?.code === 'P2025') {
        return res.status(404).json({
            error: { code: 'NOT_FOUND', message: 'Social work order item not found' },
        });
    }
    if (err?.statusCode) {
        return res.status(err.statusCode).json({
            error: { code: err.code || 'REQUEST_ERROR', message: err.message },
        });
    }
    return next(err);
}

export async function listSocialItemsHandler(req, res, next) {
    try {
        const { id } = workOrderIdParamSchema.parse(req.params);
        const items = await getSocialItemsForWorkOrder(id, req.user);
        return res.status(200).json({ items });
    } catch (err) {
        return handleError(err, res, next);
    }
}

export async function createSocialItemHandler(req, res, next) {
    try {
        const { id } = workOrderIdParamSchema.parse(req.params);
        const input = createSocialItemSchema.parse(req.body);
        const item = await addSocialItemToWorkOrder(id, input, req.user);
        return res.status(201).json({ item });
    } catch (err) {
        return handleError(err, res, next);
    }
}

export async function updateSocialItemHandler(req, res, next) {
    try {
        const { itemId } = socialItemIdParamSchema.parse(req.params);
        const input = updateSocialItemSchema.parse(req.body);
        const item = await updateSocialItemById(itemId, input, req.user);
        return res.status(200).json({ item });
    } catch (err) {
        return handleError(err, res, next);
    }
}

export async function deleteSocialItemHandler(req, res, next) {
    try {
        const { itemId } = socialItemIdParamSchema.parse(req.params);
        const deleted = await removeSocialItemById(itemId, req.user);
        return res.status(200).json({ deleted });
    } catch (err) {
        return handleError(err, res, next);
    }
}