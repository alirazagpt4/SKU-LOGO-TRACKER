// src/api/workOrders.api.js
import { apiClient } from './client';

export const workOrdersApi = {
    list: (params) => apiClient.get('/work-orders', params),
    getById: (id) => apiClient.get(`/work-orders/${id}`),
    create: (payload) => apiClient.post('/work-orders', payload),
    update: (id, payload) => apiClient.patch(`/work-orders/${id}`, payload),
    remove: (id) => apiClient.delete(`/work-orders/${id}`),
};