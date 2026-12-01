import * as service from './health.service.js';

export function live(req, res) {
    res.status(200).json(service.getLiveness());
}

export async function ready(req, res, next) {
    try {
        const report = await service.getReadiness();
        res.status(report.status === 'ok' ? 200 : 503).json(report);
    } catch (err) {
        next(err);
    }
}