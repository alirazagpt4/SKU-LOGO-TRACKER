// src/api/auth.api.js
import { apiClient } from './client';

export const authApi = {
    login: (credentials) => apiClient.post('/auth/login', credentials),
    me: () => apiClient.get('/auth/me'),
};