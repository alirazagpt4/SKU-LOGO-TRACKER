import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { workOrdersApi } from '../api/workOrders.api';
import { agenciesApi } from '../api/agencies.api';

function extractList(data, key) {
    if (Array.isArray(data)) return data;
    if (Array.isArray(data?.[key])) return data[key];
    if (Array.isArray(data?.data)) return data.data;
    return [];
}

export function useWorkOrders(params = {}) {
    const query = useQuery({
        queryKey: ['work-orders', params],
        queryFn: () => workOrdersApi.list(params),
    });

    return {
        ...query,
        workOrders: extractList(query.data, 'workOrders'),
    };
}

export function useAgenciesList() {
    const query = useQuery({
        queryKey: ['agencies'],
        queryFn: () => agenciesApi.list(),
    });

    return {
        ...query,
        agencies: extractList(query.data, 'agencies'),
    };
}

export function useCreateWorkOrder() {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: (payload) => workOrdersApi.create(payload),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['work-orders'] });
            queryClient.invalidateQueries({ queryKey: ['articles'] });
        },
    });
}

export function useUpdateWorkOrder() {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: ({ id, payload }) => workOrdersApi.update(id, payload),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['work-orders'] });
            queryClient.invalidateQueries({ queryKey: ['articles'] });
        },
    });
}


export function useContentTypes({ includeInactive = false } = {}) {
    const query = useQuery({
        queryKey: ['content-types', { includeInactive }],
        queryFn: () => workOrdersApi.getContentTypes(includeInactive ? { includeInactive: true } : undefined),
    });

    return {
        ...query,
        contentTypes: extractList(query.data, 'contentTypes'),
    };
}

export function useCreateContentType() {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: (payload) => workOrdersApi.createContentType(payload),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['content-types'] });
        },
    });
}

export function useUpdateContentType() {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: ({ id, payload }) => workOrdersApi.updateContentType(id, payload),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['content-types'] });
        },
    });
}

export function useEligibleSocialArticles() {
    const query = useQuery({
        queryKey: ['work-orders', 'social', 'eligible-articles'],
        queryFn: () => workOrdersApi.getEligibleSocialArticles(),
    });

    return {
        ...query,
        eligibleArticles: extractList(query.data, 'articles'),
    };
}

export function useAddSocialItem() {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: ({ workOrderId, payload }) =>
            workOrdersApi.addSocialItem(workOrderId, payload),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['work-orders'] });
            queryClient.invalidateQueries({ queryKey: ['social-media-tracker'] });
        },
    });
}

export function useUpdateSocialItem() {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: ({ itemId, payload }) => workOrdersApi.updateSocialItem(itemId, payload),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['work-orders'] });
            // Social Media Tracker reads from its own query key, not 'work-orders' —
            // without this, Approve/Reject/Mark Live on that page never refreshed
            // automatically and needed a manual page reload.
            queryClient.invalidateQueries({ queryKey: ['social-media-tracker'] });
        },
    });
}

export function useRemoveSocialItem() {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: ({ itemId }) => workOrdersApi.removeSocialItem(itemId),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['work-orders'] });
            queryClient.invalidateQueries({ queryKey: ['social-media-tracker'] });
        },
    });
}

export function useEligibleShootArticles() {
    const query = useQuery({
        queryKey: ['work-orders', 'webshoot', 'eligible-articles'],
        queryFn: () => workOrdersApi.getEligibleShootArticles(),
    });

    return {
        ...query,
        eligibleShootArticles: extractList(query.data, 'articles'),
    };
}

export function useAddShootItem() {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: ({ workOrderId, payload }) => workOrdersApi.addShootItem(workOrderId, payload),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['work-orders'] });
            queryClient.invalidateQueries({ queryKey: ['articles'] });
        },
    });
}

export function useUpdateShootItem() {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: ({ itemId, payload }) => workOrdersApi.updateShootItem(itemId, payload),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['work-orders'] });
            queryClient.invalidateQueries({ queryKey: ['articles'] });
        },
    });
}