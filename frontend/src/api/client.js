// src/api/client.js
const API_BASE_URL = import.meta.env.VITE_API_BASE_URL;

let getAccessToken = () => localStorage.getItem('sku_tracker_token');
let onUnauthorized = null;

export function configureApiClient({ tokenGetter, unauthorizedHandler }) {
    if (tokenGetter) getAccessToken = tokenGetter;
    if (unauthorizedHandler) onUnauthorized = unauthorizedHandler;
}

export async function apiRequest(endpoint, options = {}) {
    if (!API_BASE_URL) {
        throw new Error('VITE_API_BASE_URL is not configured.');
    }

    const token = getAccessToken?.();
    const headers = {
        'Content-Type': 'application/json',
        ...(options.headers || {}),
    };

    if (token) {
        headers.Authorization = `Bearer ${token}`;
    }

    const response = await fetch(`${API_BASE_URL}${endpoint}`, {
        ...options,
        headers,
    });

    if (response.status === 401) {
        onUnauthorized?.();
    }

    const isJson = response.headers.get('content-type')?.includes('application/json');
    const payload = isJson ? await response.json() : null;

    if (!response.ok) {
        const message =
            payload?.error?.message ??
            payload?.message ??
            `Request failed with status ${response.status}`;
        const error = new Error(message);
        error.statusCode = response.status;
        error.code = payload?.error?.code ?? payload?.code ?? 'API_ERROR';
        error.payload = payload;
        throw error;
    }

    return payload;
}

export const apiClient = {
    get: (endpoint, params) => {
        const query = params
            ? '?' +
            new URLSearchParams(
                Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== '')
            ).toString()
            : '';
        return apiRequest(`${endpoint}${query}`, { method: 'GET' });
    },
    post: (endpoint, body) =>
        apiRequest(endpoint, { method: 'POST', body: JSON.stringify(body) }),
    patch: (endpoint, body) =>
        apiRequest(endpoint, { method: 'PATCH', body: JSON.stringify(body) }),
    delete: (endpoint) => apiRequest(endpoint, { method: 'DELETE' }),
};