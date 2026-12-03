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