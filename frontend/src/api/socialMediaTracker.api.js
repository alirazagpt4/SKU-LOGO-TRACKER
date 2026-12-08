// src/api/socialMediaTracker.api.js
import { apiClient } from './client';

export const socialMediaTrackerApi = {
    list: () => apiClient.get('/social-media-tracker'),
};
