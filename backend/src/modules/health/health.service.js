import * as repo from './health.repository.js';

export function getLiveness() {
    return { status: 'ok', uptimeSeconds: Math.round(process.uptime()) };
}

export async function getReadiness() {
    const started = Date.now();
    let dbStatus = 'up';
    try {
        await repo.pingDatabase();
    } catch {
        dbStatus = 'down';
    }

    const mem = process.memoryUsage();
    return {
        status: dbStatus === 'up' ? 'ok' : 'degraded',
        timestamp: new Date().toISOString(),
        uptimeSeconds: Math.round(process.uptime()),
        database: { status: dbStatus, latencyMs: Date.now() - started },
        memoryMb: Math.round(mem.rss / 1024 / 1024),
        nodeVersion: process.version,
    };
}