import {
    createWorkOrderSchema,
    listWorkOrdersQuerySchema,
    updateWorkOrderSchema,
    workOrderIdParamSchema,
} from './work-orders.schema.js';
import {
    createNewWorkOrder,
    getAllWorkOrders,
    getShootEligibleArticles,
    getSocialEligibleArticles,
    getWorkOrderById,
    removeWorkOrderById,
    updateWorkOrderById,
} from './work-orders.service.js';

function handleControllerError(err, res, next) {
    if (err?.name === 'ZodError') {
        return res.status(400).json({
            error: {
                code: 'VALIDATION_ERROR',
                message: 'Invalid request data',
                details: err.issues,
            },
        });
    }

    if (err?.code === 'P2002') {
        return res.status(409).json({
            error: {
                code: 'CONFLICT',
                message: 'Work order code already exists',
            },
        });
    }

    if (err?.code === 'P2025') {
        return res.status(404).json({
            error: {
                code: 'NOT_FOUND',
                message: 'Work order not found',
            },
        });
    }

    if (err?.statusCode) {
        return res.status(err.statusCode).json({
            error: {
                code: err.code || 'REQUEST_ERROR',
                message: err.message,
            },
        });
    }

    return next(err);
}

export async function listSocialEligibleArticlesHandler(req, res, next) {
    try {
        const q = typeof req.query.q === 'string' ? req.query.q : '';
        const agencyId = typeof req.query.agencyId === 'string' ? req.query.agencyId : null;
        const articles = await getSocialEligibleArticles(q, req.user, agencyId);
        return res.status(200).json({ articles });
    } catch (err) {
        return handleControllerError(err, res, next);
    }
}

export async function listShootEligibleArticlesHandler(req, res, next) {
    try {
        const q = typeof req.query.q === 'string' ? req.query.q : '';
        const agencyId = typeof req.query.agencyId === 'string' ? req.query.agencyId : null;
        const articles = await getShootEligibleArticles(q, req.user, agencyId);
        return res.status(200).json({ articles });
    } catch (err) {
        return handleControllerError(err, res, next);
    }
}

export async function listWorkOrdersHandler(req, res, next) {
    try {
        const filters = listWorkOrdersQuerySchema.parse(req.query);
        const workOrders = await getAllWorkOrders(filters, req.user);
        return res.status(200).json({ workOrders });
    } catch (err) {
        return handleControllerError(err, res, next);
    }
}

export async function getWorkOrderByIdHandler(req, res, next) {
    try {
        const { id } = workOrderIdParamSchema.parse(req.params);
        const workOrder = await getWorkOrderById(id, req.user);
        return res.status(200).json({ workOrder });
    } catch (err) {
        return handleControllerError(err, res, next);
    }
}

export async function createWorkOrderHandler(req, res, next) {
    try {
        const input = createWorkOrderSchema.parse(req.body);
        const workOrder = await createNewWorkOrder(input, req.user);
        return res.status(201).json({ workOrder });
    } catch (err) {
        return handleControllerError(err, res, next);
    }
}

export async function updateWorkOrderByIdHandler(req, res, next) {
    try {
        const { id } = workOrderIdParamSchema.parse(req.params);
        const input = updateWorkOrderSchema.parse(req.body);
        const workOrder = await updateWorkOrderById(id, input, req.user);
        return res.status(200).json({ workOrder });
    } catch (err) {
        return handleControllerError(err, res, next);
    }
}

export async function deleteWorkOrderByIdHandler(req, res, next) {
    try {
        const { id } = workOrderIdParamSchema.parse(req.params);
        const deleted = await removeWorkOrderById(id, req.user);
        return res.status(200).json({ deleted });
    } catch (err) {
        return handleControllerError(err, res, next);
    }
}
