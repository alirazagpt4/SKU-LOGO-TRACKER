export function normalizeKey(value) {
    return String(value ?? '').trim().toLowerCase();
}

export function indexSocialTrackerRows(trackerRows = []) {
    const byId = new Map();
    const bySku = new Map();

    for (const row of trackerRows) {
        const articleId = row?.article?.id ?? row?.articleId;
        const sku = normalizeKey(row?.article?.skuCode ?? row?.skuCode);

        if (articleId != null) {
            const key = String(articleId);
            const list = byId.get(key) || [];
            list.push(row);
            byId.set(key, list);
        }

        if (sku) {
            const list = bySku.get(sku) || [];
            list.push(row);
            bySku.set(sku, list);
        }
    }

    return { byId, bySku };
}

export function combineArticlesWithSocial(articles = [], trackerRows = []) {
    const { byId, bySku } = indexSocialTrackerRows(trackerRows);

    return articles.map((article) => {
        const idRows = article?.id != null ? byId.get(String(article.id)) || [] : [];
        const skuRows = idRows.length === 0 ? bySku.get(normalizeKey(article?.skuCode)) || [] : [];

        const seen = new Set();
        const merged = [];
        for (const row of [...idRows, ...skuRows]) {
            const dedupeKey = row?.id ?? row;
            if (seen.has(dedupeKey)) continue;
            seen.add(dedupeKey);
            merged.push(row);
        }

        return {
            ...article,
            socialTrackerRows: merged,
        };
    });
}


