import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { articlesApi } from '../api/articles.api';

function extractArticles(data) {
    if (Array.isArray(data)) return data;
    if (Array.isArray(data?.articles)) return data.articles;
    if (Array.isArray(data?.data)) return data.data;
    return [];
}

export function useArticles(params = {}) {
    const query = useQuery({
        queryKey: ['articles', params],
        queryFn: () => articlesApi.list(params),
    });

    return {
        ...query,
        articles: extractArticles(query.data),
    };
}

export function useCreateArticle() {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: (payload) => articlesApi.create(payload),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['articles'] });
        },
    });
}

export function useUpdateArticleStep() {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: ({ id, payload }) => articlesApi.update(id, payload),
        onSuccess: (_, variables) => {
            queryClient.invalidateQueries({ queryKey: ['articles'] });
            queryClient.invalidateQueries({ queryKey: ['article-detail', variables.id] });
        },
    });
}