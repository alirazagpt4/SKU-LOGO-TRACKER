export function buildAgencyRateMaps(agency) {
    const shootRateMap = new Map(
        (agency?.shootRates || []).map((rate) => [rate.shootType, rate]),
    );
    const contentRateMap = new Map(
        (agency?.contentRates || []).map((rate) => [rate.contentTypeId, rate]),
    );
    return { shootRateMap, contentRateMap };
}

export function resolveItemPrice({ rate, overridePrice, label, strict = false }) {
    const hasEnabledCardPrice =
        rate?.enabled && rate.price !== null && rate.price !== undefined;

    if (hasEnabledCardPrice) {
        return Number(rate.price);
    }

    if (strict) {
        const err = new Error(`${label} is not enabled on this agency's rate card`);
        err.statusCode = 400;
        err.code = 'RATE_DISABLED';
        throw err;
    }

    if (overridePrice === undefined || overridePrice === null || overridePrice === '') {
        return null;
    }

    const parsed = Number(overridePrice);
    if (!Number.isFinite(parsed) || parsed < 0) {
        const err = new Error(`Invalid price for ${label}`);
        err.statusCode = 400;
        err.code = 'VALIDATION_ERROR';
        throw err;
    }

    return parsed;
}

export function calculateLineTotal({ price, qty = 1, isShoot = false }) {
    const unitPrice = Number(price);
    const safePrice = Number.isFinite(unitPrice) && unitPrice >= 0 ? unitPrice : 0;
    if (isShoot) return safePrice;

    const parsedQty = Number(qty);
    const safeQty = Number.isInteger(parsedQty) && parsedQty >= 1 ? parsedQty : 1;
    return safeQty * safePrice;
}
