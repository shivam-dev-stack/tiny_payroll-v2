import axios from 'axios';
import { useAuthStore } from '../stores/authStore';

const API_BASE_URL = (import.meta.env.VITE_API_URL || 'http://localhost:5000').replace(/\/+$/, '');

const apiClient = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request interceptor: Add auth header and workspace ID
apiClient.interceptors.request.use((config) => {
  const { token, currentWorkspaceId } = useAuthStore.getState();

  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }

  const isWorkspaceIndependentAuthRequest = /\/api\/auth\/(login|signup|me)(?:\/|$|\?)/.test(
    config.url || ''
  );
  if (currentWorkspaceId && !isWorkspaceIndependentAuthRequest) {
    config.headers['X-Workspace-Id'] = currentWorkspaceId;
  }

  return config;
});

// Response interceptor: Handle 401 logout
apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    const requestUrl = error.config?.url || '';
    const isAuthCredentialRequest = /\/api\/auth\/(login|signup)(?:\/|$|\?)/.test(requestUrl);
    if (error.response?.status === 401 && !isAuthCredentialRequest) {
      useAuthStore.getState().logout();
      if (window.location.pathname !== '/login') {
        window.location.href = '/login';
      }
    }
    return Promise.reject(error);
  }
);

export default apiClient;
