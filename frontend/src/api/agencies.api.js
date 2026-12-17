// src/api/agencies.api.js
import { apiClient } from './client';

export const agenciesApi = {
    list: (params) => apiClient.get('/agencies', params),
    getById: (id) => apiClient.get(`/agencies/${id}`),
    create: (payload) => apiClient.post('/agencies', payload),
    update: (id, payload) => apiClient.patch(`/agencies/${id}`, payload),
    remove: (id) => apiClient.delete(`/agencies/${id}`),
};
