import {
    createAgencyService,
    deleteAgencyService,
    getAgencyByIdService,
    getAllAgencies,
    updateAgencyService,
} from './agencies.service.js';
import {
    agencyIdParamSchema,
    createAgencySchema,
    listAgenciesQuerySchema,
    updateAgencySchema,
} from './agencies.schema.js';

export async function listAgenciesHandler(req, res, next) {
    try {
        const query = listAgenciesQuerySchema.parse(req.query);
        const agencies = await getAllAgencies(query);
        return res.status(200).json({ agencies });
    } catch (err) {
        return next(err);
    }
}

export async function getAgencyByIdHandler(req, res, next) {
    try {
        const { id } = agencyIdParamSchema.parse(req.params);
        const agency = await getAgencyByIdService(id);
        return res.status(200).json({ agency });
    } catch (err) {
        return next(err);
    }
}

export async function createAgencyHandler(req, res, next) {
    try {
        const payload = createAgencySchema.parse(req.body);
        const agency = await createAgencyService(payload);
        return res.status(201).json({ agency });
    } catch (err) {
        return next(err);
    }
}

export async function updateAgencyHandler(req, res, next) {
    try {
        const { id } = agencyIdParamSchema.parse(req.params);
        const payload = updateAgencySchema.parse(req.body);
        const agency = await updateAgencyService(id, payload);
        return res.status(200).json({ agency });
    } catch (err) {
        return next(err);
    }
}

export async function deleteAgencyHandler(req, res, next) {
    try {
        const { id } = agencyIdParamSchema.parse(req.params);
        const agency = await deleteAgencyService(id);
        return res.status(200).json({
            message: 'Agency deactivated successfully',
            agency,
        });
    } catch (err) {
        return next(err);
    }
}