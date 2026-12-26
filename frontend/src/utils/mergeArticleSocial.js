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
        const idMatch = article?.id != null ? byId.get(String(article.id)) : null;
        const skuMatch = bySku.get(normalizeKey(article?.skuCode));
        const socialTrackerRows = idMatch || skuMatch || [];

        return {
            ...article,
            socialTrackerRows,
        };
    });
}
