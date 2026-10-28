import { create } from 'zustand';

const configuredApiUrl = (import.meta.env.VITE_API_URL || 'http://localhost:5000').replace(/\/+$/, '');
const API_URL = configuredApiUrl.endsWith('/api')
  ? configuredApiUrl
  : `${configuredApiUrl}/api`;

async function readResponse(response, fallback) {
  const text = await response.text();
  let data;

  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    throw new Error(
      `API returned a non-JSON response (HTTP ${response.status}). Check VITE_API_URL.`
    );
  }

  if (!response.ok) {
    throw new Error(data?.details?.[0]?.message || data?.message || fallback);
  }

  return data;
}

export const useAuthStore = create((set) => ({
  // State
  user: null,
  workspaces: [],
  currentWorkspaceId: null,
  token: null,
  isLoading: false,
  error: null,

  // Actions
  setUser: (user) => set({ user }),
  setWorkspaces: (workspaces) => set({ workspaces }),
  setCurrentWorkspaceId: (id) => set({ currentWorkspaceId: id }),
  setToken: (token) => set({ token }),
  setIsLoading: (loading) => set({ isLoading: loading }),
  setError: (error) => set({ error }),

  // Login
  login: async (email, password) => {
    set({ isLoading: true, error: null });
    try {
      const response = await fetch(`${API_URL}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      
      const data = await readResponse(response, 'Login failed');
      set({
        user: data.user,
        workspaces: data.workspaces,
        token: data.token,
        currentWorkspaceId: data.workspaces[0]?.id || null,
        isLoading: false,
      });

      localStorage.setItem('token', data.token);
      localStorage.setItem('user', JSON.stringify(data.user));
      localStorage.setItem('workspaces', JSON.stringify(data.workspaces));
      localStorage.setItem('currentWorkspaceId', data.workspaces[0]?.id);

      return true;
    } catch (err) {
      set({ error: err.message, isLoading: false });
      return false;
    }
  },

  // Signup
  signup: async (email, password, fullName, workspaceName) => {
    set({ isLoading: true, error: null });
    try {
      const response = await fetch(`${API_URL}/auth/signup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email,
          password,
          fullName,
          workspaceName,
        }),
      });

      const data = await readResponse(response, 'Signup failed');
      set({
        user: data.user,
        workspaces: [data.workspace],
        token: data.token,
        currentWorkspaceId: data.workspace.id,
        isLoading: false,
      });

      localStorage.setItem('token', data.token);
      localStorage.setItem('user', JSON.stringify(data.user));
      localStorage.setItem('workspaces', JSON.stringify([data.workspace]));
      localStorage.setItem('currentWorkspaceId', data.workspace.id);

      return true;
    } catch (err) {
      set({ error: err.message, isLoading: false });
      return false;
    }
  },

  // Switch workspace
  switchWorkspace: (workspaceId) => {
    set({ currentWorkspaceId: workspaceId });
    localStorage.setItem('currentWorkspaceId', workspaceId);
  },

  // Logout
  logout: () => {
    set({
      user: null,
      workspaces: [],
      currentWorkspaceId: null,
      token: null,
    });
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    localStorage.removeItem('workspaces');
    localStorage.removeItem('currentWorkspaceId');
  },

  // Restore from localStorage
  restoreFromStorage: () => {
    const token = localStorage.getItem('token');
    const user = localStorage.getItem('user');
    const workspaces = localStorage.getItem('workspaces');
    const currentWorkspaceId = localStorage.getItem('currentWorkspaceId');

    if (token && user && workspaces) {
      set({
        token,
        user: JSON.parse(user),
        workspaces: JSON.parse(workspaces),
        currentWorkspaceId,
      });
      return true;
    }
    return false;
  },
}));
