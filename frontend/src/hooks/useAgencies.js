import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { agenciesApi } from '../api/agencies.api';

function extractAgencies(data) {
    if (Array.isArray(data)) return data;
    if (Array.isArray(data?.agencies)) return data.agencies;
    if (Array.isArray(data?.data)) return data.data;
    return [];
}

export function useAgencies(params = {}) {
    const query = useQuery({
        queryKey: ['agencies', params],
        queryFn: () => agenciesApi.list(params),
    });

    return {
        ...query,
        agencies: extractAgencies(query.data),
    };
}

export function useCreateAgency() {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: (payload) => agenciesApi.create(payload),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['agencies'] });
        },
    });
}

export function useUpdateAgency() {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: ({ id, payload }) => agenciesApi.update(id, payload),
        onSuccess: (_data, variables) => {
            queryClient.invalidateQueries({ queryKey: ['agencies'] });
            if (variables?.id) {
                queryClient.invalidateQueries({ queryKey: ['agency', variables.id] });
            }
            queryClient.invalidateQueries({ queryKey: ['work-orders'] });
            queryClient.invalidateQueries({ queryKey: ['eligible-social-articles'] });
            queryClient.invalidateQueries({ queryKey: ['eligible-shoot-articles'] });
        },
    });
}
