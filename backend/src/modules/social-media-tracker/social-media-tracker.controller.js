import { getTrackerRows } from './social-media-tracker.service.js';

export async function listTrackerHandler(req, res, next) {
    try {
        const { columns, rows } = await getTrackerRows(req.user);
        return res.status(200).json({ columns, rows });
    } catch (err) {
        return next(err);
    }
}
