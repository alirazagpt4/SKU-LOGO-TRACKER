// src/api/workOrders.api.js
import { apiClient } from './client';

export const workOrdersApi = {
    list: (params) => apiClient.get('/work-orders', params),
    getById: (id) => apiClient.get(`/work-orders/${id}`),
    create: (payload) => apiClient.post('/work-orders', payload),
    update: (id, payload) => apiClient.patch(`/work-orders/${id}`, payload),
    switchAgency: (id, { agencyId, strictRates = true, preserveManualPrices = false }) =>
        apiClient.patch(`/work-orders/${id}`, {
            agencyId,
            strictRates,
            preserveManualPrices,
        }),
    remove: (id) => apiClient.delete(`/work-orders/${id}`),
    getContentTypes: (params) => apiClient.get('/content-types', params),
    createContentType: (payload) => apiClient.post('/content-types', payload),
    updateContentType: (id, payload) => apiClient.patch(`/content-types/${id}`, payload),
    getEligibleSocialArticles: (params) =>
        apiClient.get('/work-orders/social/eligible-articles', params),
    addSocialItem: (workOrderId, payload) =>
        apiClient.post(`/work-orders/${workOrderId}/social-items`, payload),
    updateSocialItem: (itemId, payload) =>
        apiClient.patch(`/work-orders/social-items/${itemId}`, payload),
    removeSocialItem: (itemId) => apiClient.delete(`/work-orders/social-items/${itemId}`),
    getEligibleShootArticles: (params) =>
        apiClient.get('/work-orders/webshoot/eligible-articles', params),
    addShootItem: (workOrderId, payload) =>
        apiClient.post(`/work-orders/${workOrderId}/shoot-items`, payload),
    updateShootItem: (itemId, payload) =>
        apiClient.patch(`/work-orders/shoot-items/${itemId}`, payload),
    removeShootItem: (itemId) => apiClient.delete(`/work-orders/shoot-items/${itemId}`),
};
