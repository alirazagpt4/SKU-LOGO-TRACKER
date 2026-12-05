// src/api/workOrders.api.js
import { apiClient } from './client';

export const workOrdersApi = {
    list: (params) => apiClient.get('/work-orders', params),
    getById: (id) => apiClient.get(`/work-orders/${id}`),
    create: (payload) => apiClient.post('/work-orders', payload),
    update: (id, payload) => apiClient.patch(`/work-orders/${id}`, payload),
    remove: (id) => apiClient.delete(`/work-orders/${id}`),
    getContentTypes: () => apiClient.get('/content-types'),
    getEligibleSocialArticles: () => apiClient.get('/work-orders/social/eligible-articles'),
    addSocialItem: (workOrderId, payload) =>
        apiClient.post(`/work-orders/${workOrderId}/social-items`, payload),
};