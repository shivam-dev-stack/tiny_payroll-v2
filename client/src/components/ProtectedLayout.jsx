import { Outlet, useParams, Navigate } from 'react-router-dom';
import { useEffect } from 'react';
import { useAuth } from '../hooks/useAuth';
import Navbar from './Navbar';
import Sidebar from './Sidebar';

export default function ProtectedLayout() {
  const { workspaceId } = useParams();
  const { currentWorkspaceId, workspaces, switchWorkspace, isAuthenticated } = useAuth();

  const isMemberWorkspace = workspaces.some((w) => w.id === workspaceId);

  useEffect(() => {
    if (isAuthenticated && isMemberWorkspace && currentWorkspaceId !== workspaceId) {
      switchWorkspace(workspaceId);
    }
  }, [currentWorkspaceId, isAuthenticated, isMemberWorkspace, switchWorkspace, workspaceId]);

  if (isAuthenticated && !isMemberWorkspace) {
    return <Navigate to="/workspaces" replace />;
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <Navbar />
      <div className="flex">
        <Sidebar />
        <main className="flex-1 p-6 lg:p-8">
          {currentWorkspaceId === workspaceId ? (
            <Outlet />
          ) : (
            <div className="p-8 text-center text-gray-600">Loading workspace...</div>
          )}
        </main>
      </div>
    </div>
  );
}
