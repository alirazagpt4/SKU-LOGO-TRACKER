// src/api/agencies.api.js
import { apiClient } from './client';

export const agenciesApi = {
    list: (params) => apiClient.get('/agencies', params),
    create: (payload) => apiClient.post('/agencies', payload),
    update: (id, payload) => apiClient.patch(`/agencies/${id}`, payload),
};