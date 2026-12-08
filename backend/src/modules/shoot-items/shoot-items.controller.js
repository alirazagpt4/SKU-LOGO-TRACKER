import {
    createShootItemSchema,
    shootItemIdParamSchema,
    updateShootItemSchema,
    workOrderIdParamSchema,
} from './shoot-items.schema.js';
import {
    addShootItemToWorkOrder,
    getShootItemsForWorkOrder,
    removeShootItemById,
    updateShootItemById,
} from './shoot-items.service.js';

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
                message: 'This article and shoot type is already assigned to the work order',
            },
        });
    }
    if (err?.code === 'P2025') {
        return res.status(404).json({
            error: { code: 'NOT_FOUND', message: 'Shoot work order item not found' },
        });
    }
    if (err?.statusCode) {
        return res.status(err.statusCode).json({
            error: { code: err.code || 'REQUEST_ERROR', message: err.message },
        });
    }
    return next(err);
}

export async function listShootItemsHandler(req, res, next) {
    try {
        const { id } = workOrderIdParamSchema.parse(req.params);
        const items = await getShootItemsForWorkOrder(id, req.user);
        return res.status(200).json({ items });
    } catch (err) {
        return handleError(err, res, next);
    }
}

export async function createShootItemHandler(req, res, next) {
    try {
        const { id } = workOrderIdParamSchema.parse(req.params);
        const input = createShootItemSchema.parse(req.body);
        const item = await addShootItemToWorkOrder(id, input, req.user);
        return res.status(201).json({ item });
    } catch (err) {
        return handleError(err, res, next);
    }
}

export async function updateShootItemHandler(req, res, next) {
    try {
        const { itemId } = shootItemIdParamSchema.parse(req.params);
        const input = updateShootItemSchema.parse(req.body);
        const item = await updateShootItemById(itemId, input, req.user);
        return res.status(200).json({ item });
    } catch (err) {
        return handleError(err, res, next);
    }
}

export async function deleteShootItemHandler(req, res, next) {
    try {
        const { itemId } = shootItemIdParamSchema.parse(req.params);
        const deleted = await removeShootItemById(itemId, req.user);
        return res.status(200).json({ deleted });
    } catch (err) {
        return handleError(err, res, next);
    }
}
