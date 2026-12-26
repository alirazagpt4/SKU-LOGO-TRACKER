import { useQuery } from '@tanstack/react-query';
import { articlesApi } from '../api/articles.api';
import { workOrdersApi } from '../api/workOrders.api';

function extractWorkOrders(data) {
    if (Array.isArray(data)) return data;
    if (Array.isArray(data?.workOrders)) return data.workOrders;
    if (Array.isArray(data?.data)) return data.data;
    return [];
}

export function useArticleDetail(articleId) {
    const detailQuery = useQuery({
        queryKey: ['article-detail', articleId],
        queryFn: () => articlesApi.getById(articleId),
        enabled: Boolean(articleId),
    });

    const embeddedWorkOrders =
        detailQuery.data?.article?.workOrders ||
        detailQuery.data?.workOrders ||
        detailQuery.data?.data?.workOrders;

    const workOrdersQuery = useQuery({
        queryKey: ['work-orders', { articleId }],
        queryFn: () => workOrdersApi.list({ articleId }),
        enabled: Boolean(articleId) && !Array.isArray(embeddedWorkOrders),
    });

    const article =
        detailQuery.data?.article || detailQuery.data?.data || detailQuery.data || null;

    const linkedWorkOrders = Array.isArray(embeddedWorkOrders)
        ? embeddedWorkOrders
        : extractWorkOrders(workOrdersQuery.data);

    return {
        article,
        linkedWorkOrders,
        isLoading: detailQuery.isLoading || (workOrdersQuery.isLoading && !Array.isArray(embeddedWorkOrders)),
        isError: detailQuery.isError || workOrdersQuery.isError,
        error: detailQuery.error || workOrdersQuery.error,
        refetch: detailQuery.refetch,
    };
}
