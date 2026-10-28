import { useAuthStore } from '../stores/authStore';

export const useAuth = () => {
  const {
    user,
    workspaces,
    currentWorkspaceId,
    token,
    isLoading,
    error,
    login,
    signup,
    logout,
    switchWorkspace,
    setCurrentWorkspaceId,
  } = useAuthStore();

  const isAuthenticated = !!token;
  const currentWorkspace = workspaces.find((w) => w.id === currentWorkspaceId);

  return {
    // State
    user,
    workspaces,
    currentWorkspace,
    currentWorkspaceId,
    token,
    isLoading,
    error,
    isAuthenticated,

    // Actions
    login,
    signup,
    logout,
    switchWorkspace,
    setCurrentWorkspaceId,
  };
};
