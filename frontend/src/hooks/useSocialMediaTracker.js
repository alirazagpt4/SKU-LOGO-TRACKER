import { useQuery } from '@tanstack/react-query';
import { socialMediaTrackerApi } from '../api/socialMediaTracker.api';

export function useSocialMediaTracker() {
    const query = useQuery({
        queryKey: ['social-media-tracker'],
        queryFn: () => socialMediaTrackerApi.list(),
    });

    const data = query.data;
    const rows = Array.isArray(data?.rows) ? data.rows : [];
    const columns = Array.isArray(data?.columns) ? data.columns : [];

    return { ...query, rows, columns };
}
