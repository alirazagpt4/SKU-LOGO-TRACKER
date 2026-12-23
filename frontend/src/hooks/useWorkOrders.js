import { useMemo } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { workOrdersApi } from '../api/workOrders.api';
import { agenciesApi } from '../api/agencies.api';

function extractList(data, key) {
    if (Array.isArray(data)) return data;
    if (Array.isArray(data?.[key])) return data[key];
    if (Array.isArray(data?.data)) return data.data;
    return [];
}

function patchWorkOrderItemInCache(queryClient, itemId, updatedItem, patchPayload) {
    const queries = queryClient.getQueriesData({ queryKey: ['work-orders'] });

    for (const [queryKey, data] of queries) {
        if (!data) continue;

        const patchList = (list) =>
            list.map((wo) => {
                const patchItems = (items) =>
                    Array.isArray(items)
                        ? items.map((it) => {
                            if (it?.id !== itemId) return it;
                            const serverItem = updatedItem?.item ?? updatedItem;
                            if (
                                serverItem &&
                                typeof serverItem === 'object' &&
                                serverItem.id === itemId
                            ) {
                                return { ...it, ...serverItem };
                            }
                            return { ...it, ...patchPayload };
                        })
                        : items;

                return {
                    ...wo,
                    socialItems: patchItems(wo.socialItems),
                    shootItems: patchItems(wo.shootItems),
                    items: patchItems(wo.items),
                };
            });

        if (Array.isArray(data)) {
            queryClient.setQueryData(queryKey, patchList(data));
        } else if (Array.isArray(data?.workOrders)) {
            queryClient.setQueryData(queryKey, { ...data, workOrders: patchList(data.workOrders) });
        } else if (Array.isArray(data?.data)) {
            queryClient.setQueryData(queryKey, { ...data, data: patchList(data.data) });
        }
    }
}

function invalidateEligiblePools(queryClient) {
    queryClient.invalidateQueries({ queryKey: ['eligible-social-articles'] });
    queryClient.invalidateQueries({ queryKey: ['eligible-shoot-articles'] });
    queryClient.invalidateQueries({ queryKey: ['work-orders', 'social', 'eligible-articles'] });
    queryClient.invalidateQueries({ queryKey: ['work-orders', 'webshoot', 'eligible-articles'] });
}

export function buildAgencyRateMaps(agency) {
    const shootRateMap = new Map();
    const contentRateMap = new Map();

    for (const rate of agency?.shootRates ?? []) {
        if (rate?.shootType) {
            shootRateMap.set(rate.shootType, rate);
        }
    }

    for (const rate of agency?.contentRates ?? []) {
        if (rate?.contentTypeId) {
            contentRateMap.set(rate.contentTypeId, rate);
        }
    }

    return { shootRateMap, contentRateMap };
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

export function useAgencyRateMaps(agencyId) {
    const { agencies, isLoading, error } = useAgenciesList();

    const maps = useMemo(() => {
        const agency = agencies.find((item) => item.id === agencyId) ?? null;
        return {
            agency,
            ...buildAgencyRateMaps(agency),
        };
    }, [agencies, agencyId]);

    return {
        ...maps,
        isLoading,
        error,
    };
}

export function useCreateWorkOrder() {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: (payload) => workOrdersApi.create(payload),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['work-orders'] });
            queryClient.invalidateQueries({ queryKey: ['articles'] });
            queryClient.invalidateQueries({ queryKey: ['agencies'] });
            invalidateEligiblePools(queryClient);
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
            queryClient.invalidateQueries({ queryKey: ['agencies'] });
            invalidateEligiblePools(queryClient);
        },
    });
}

export function useContentTypes({ includeInactive = false } = {}) {
    const query = useQuery({
        queryKey: ['content-types', { includeInactive }],
        queryFn: () =>
            workOrdersApi.getContentTypes(includeInactive ? { includeInactive: true } : undefined),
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
            invalidateEligiblePools(queryClient);
        },
    });
}

export function useEligibleSocialArticles(agencyId = null) {
    const query = useQuery({
        queryKey: ['eligible-social-articles', agencyId || null],
        queryFn: () =>
            workOrdersApi.getEligibleSocialArticles(agencyId ? { agencyId } : undefined),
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
            queryClient.invalidateQueries({ queryKey: ['agencies'] });
            invalidateEligiblePools(queryClient);
        },
    });
}

export function useUpdateSocialItem() {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: ({ itemId, payload }) => workOrdersApi.updateSocialItem(itemId, payload),
        onSuccess: (res, { itemId, payload }) => {
            patchWorkOrderItemInCache(queryClient, itemId, res, payload);
            queryClient.invalidateQueries({ queryKey: ['work-orders'] });
            queryClient.invalidateQueries({ queryKey: ['social-media-tracker'] });
            queryClient.invalidateQueries({ queryKey: ['agencies'] });
            invalidateEligiblePools(queryClient);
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
            queryClient.invalidateQueries({ queryKey: ['agencies'] });
            invalidateEligiblePools(queryClient);
        },
    });
}

export function useEligibleShootArticles(agencyId = null) {
    const query = useQuery({
        queryKey: ['eligible-shoot-articles', agencyId || null],
        queryFn: () =>
            workOrdersApi.getEligibleShootArticles(agencyId ? { agencyId } : undefined),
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
            queryClient.invalidateQueries({ queryKey: ['agencies'] });
            invalidateEligiblePools(queryClient);
        },
    });
}

export function useUpdateShootItem() {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: ({ itemId, payload }) => workOrdersApi.updateShootItem(itemId, payload),
        onSuccess: (res, { itemId, payload }) => {
            patchWorkOrderItemInCache(queryClient, itemId, res, payload);
            queryClient.invalidateQueries({ queryKey: ['work-orders'] });
            queryClient.invalidateQueries({ queryKey: ['articles'] });
            queryClient.invalidateQueries({ queryKey: ['agencies'] });
            invalidateEligiblePools(queryClient);
        },
    });
}

export function useRemoveShootItem() {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: ({ itemId }) => workOrdersApi.removeShootItem(itemId),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['work-orders'] });
            queryClient.invalidateQueries({ queryKey: ['articles'] });
            queryClient.invalidateQueries({ queryKey: ['agencies'] });
            invalidateEligiblePools(queryClient);
        },
    });
}
