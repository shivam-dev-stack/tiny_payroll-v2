import { Outlet, useParams, Navigate } from 'react-router-dom';
import { useEffect } from 'react';
import { useAuth } from '../hooks/useAuth';
import Navbar from './Navbar';
import Sidebar from './Sidebar';

export default function ProtectedLayout() {
  const { workspaceId } = useParams();
  const { currentWorkspaceId, setCurrentWorkspaceId, isAuthenticated } = useAuth();

  useEffect(() => {
    if (isAuthenticated && !currentWorkspaceId) {
      setCurrentWorkspaceId(workspaceId);
    }
  }, [currentWorkspaceId, isAuthenticated, setCurrentWorkspaceId, workspaceId]);

  // Redirect only when an existing selection conflicts with the requested workspace.
  if (isAuthenticated && currentWorkspaceId && currentWorkspaceId !== workspaceId) {
    return <Navigate to={`/workspace/${currentWorkspaceId}/dashboard`} replace />;
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <Navbar />
      <div className="flex">
        <Sidebar />
        <main className="flex-1 p-6 lg:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
