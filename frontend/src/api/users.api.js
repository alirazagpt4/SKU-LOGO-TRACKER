import { apiClient } from './client';

export const usersApi = {
    list: () => apiClient.get('/users'),
    create: (payload) => apiClient.post('/users', payload),
    updateStatus: (id, active) => apiClient.patch(`/users/${id}/status`, { active }),
};
