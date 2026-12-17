import { useQuery } from '@tanstack/react-query';
import { socialMediaTrackerApi } from '../api/socialMediaTracker.api';

export function useSocialMediaTracker() {
    const query = useQuery({
        queryKey: ['social-media-tracker'],
        queryFn: () => socialMediaTrackerApi.list(),
    });

    const payload = query.data?.data ?? query.data ?? {};
    const rows = Array.isArray(payload?.rows) ? payload.rows : [];
    const columns = Array.isArray(payload?.columns) ? payload.columns : [];

    return { ...query, rows, columns };
}
