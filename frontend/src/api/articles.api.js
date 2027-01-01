// src/api/articles.api.js
import { apiClient } from './client';

export const articlesApi = {
    list: (params) => apiClient.get('/articles', params),
    getById: (id) => apiClient.get(`/articles/${id}`),
    create: (payload) => apiClient.post('/articles', payload),
    update: (id, payload) => apiClient.patch(`/articles/${id}`, payload),
    remove: (id) => apiClient.delete(`/articles/${id}`),
};
