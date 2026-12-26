import {
    createAgency,
    findAgencyById,
    findAgencyByName,
    listActiveContentTypes,
    listAgencies,
    updateAgency,
} from './agencies.repository.js';

const VALID_SHOOT_TYPES = ['web_and_ai_shoot'];
const SHOOT_TYPE_ALIAS_MAP = {
    web_shoot: 'web_and_ai_shoot',
    ai_shoot: 'web_and_ai_shoot',
    web_and_ai_shoot: 'web_and_ai_shoot',
};

function createHttpError(statusCode, message) {
    const err = new Error(message);
    err.statusCode = statusCode;
    return err;
}

function normalizePrice(value, label) {
    if (value === '' || value === null || value === undefined) {
        return null;
    }
    const num = Number(value);
    if (!Number.isFinite(num) || num < 0) {
        throw createHttpError(400, `${label} must be a valid non-negative number`);
    }
    return num;
}

function normalizeShootRates(rawShootRates) {
    if (!Array.isArray(rawShootRates)) return undefined;

    const map = new Map();
    for (const item of rawShootRates) {
        const canonicalType = SHOOT_TYPE_ALIAS_MAP[item?.shootType];
        if (!canonicalType || !VALID_SHOOT_TYPES.includes(canonicalType)) continue;

        const enabled = Boolean(item.enabled);
        const price = enabled ? normalizePrice(item.price, `${canonicalType} price`) : null;

        // Agar pehle se set hai to enabled/price ko preserve ya overwrite karo
        const prev = map.get(canonicalType);
        map.set(canonicalType, {
            shootType: canonicalType,
            enabled: prev?.enabled || enabled,
            price: enabled ? price : prev?.enabled ? prev.price : null,
        });
    }

    return VALID_SHOOT_TYPES.map(
        (shootType) => map.get(shootType) || { shootType, enabled: false, price: null },
    );
}

async function normalizeContentRates(rawContentRates) {
    if (!Array.isArray(rawContentRates)) return undefined;

    const activeTypes = await listActiveContentTypes();
    const validIds = new Set(activeTypes.map((ct) => ct.id));

    const normalized = [];
    for (const item of rawContentRates) {
        const contentTypeId = item?.contentTypeId;
        if (!contentTypeId || !validIds.has(contentTypeId)) continue;
        const enabled = Boolean(item.enabled);
        const price = enabled ? normalizePrice(item.price, 'Content type price') : null;
        normalized.push({
            contentTypeId,
            enabled,
            price,
        });
    }
    return normalized;
}

function normalizeOptionalString(val) {
    if (val === undefined) return undefined;
    if (val === null) return null;
    const trimmed = String(val).trim();
    return trimmed === '' ? null : trimmed;
}

export async function getAllAgencies(filters = {}) {
    const where = {};

    if (typeof filters.active === 'boolean') {
        where.active = filters.active;
    }

    if (filters.search) {
        where.name = {
            contains: filters.search,
            mode: 'insensitive',
        };
    }

    return listAgencies(where);
}

export async function getAgencyByIdService(id) {
    const agency = await findAgencyById(id);
    if (!agency) {
        throw createHttpError(404, 'Agency not found');
    }
    return agency;
}

export async function createAgencyService(payload) {
    const name = String(payload.name || '').trim();
    if (!name) {
        throw createHttpError(400, 'Agency name is required');
    }

    const existing = await findAgencyByName(name);
    if (existing) {
        throw createHttpError(409, 'Agency with this name already exists');
    }

    const shootRates = normalizeShootRates(payload.priceList?.shootRates ?? payload.shootRates) || [];
    const contentRates =
        (await normalizeContentRates(payload.priceList?.contentRates ?? payload.contentRates)) || [];

    return createAgency(
        {
            name,
            pocName: normalizeOptionalString(payload.pocName) ?? null,
            pocPhone: normalizeOptionalString(payload.pocPhone) ?? null,
            active: payload.active ?? true,
        },
        { shootRates, contentRates },
    );
}

export async function updateAgencyService(id, payload) {
    await getAgencyByIdService(id);

    if (payload.name !== undefined) {
        const trimmedName = String(payload.name || '').trim();
        if (!trimmedName) {
            throw createHttpError(400, 'Agency name cannot be empty');
        }
        const duplicate = await findAgencyByName(trimmedName);
        if (duplicate && duplicate.id !== id) {
            throw createHttpError(409, 'Agency with this name already exists');
        }
    }

    const data = {};
    if (payload.name !== undefined) data.name = String(payload.name).trim();
    if (payload.pocName !== undefined) data.pocName = normalizeOptionalString(payload.pocName);
    if (payload.pocPhone !== undefined) data.pocPhone = normalizeOptionalString(payload.pocPhone);
    if (payload.active !== undefined) data.active = Boolean(payload.active);

    const shootRates = normalizeShootRates(payload.priceList?.shootRates ?? payload.shootRates);
    const contentRates = await normalizeContentRates(
        payload.priceList?.contentRates ?? payload.contentRates,
    );

    return updateAgency(id, data, { shootRates, contentRates });
}

export async function deleteAgencyService(id) {
    await getAgencyByIdService(id);
    return updateAgency(id, { active: false });
}
