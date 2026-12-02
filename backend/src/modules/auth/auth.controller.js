import * as service from './auth.service.js';

export async function login(req, res, next) {
    try {
        const data = await service.login(req.validated.body);
        res.status(200).json(data);
    } catch (err) {
        next(err);
    }
}