import { Outlet, useParams, Navigate } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { useAuth } from '../hooks/useAuth';
import Navbar from './Navbar';
import Sidebar from './Sidebar';

export default function ProtectedLayout() {
  const { workspaceId } = useParams();
  const { currentWorkspaceId, workspaces, switchWorkspace, isAuthenticated } = useAuth();
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);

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
    <div className="min-h-screen flex flex-col bg-gray-50">
      <Navbar onToggleSidebar={() => setIsMobileSidebarOpen((open) => !open)} />
      <div className="flex flex-1 min-w-0">
        <Sidebar
          isOpen={isMobileSidebarOpen}
          onClose={() => setIsMobileSidebarOpen(false)}
        />
        <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8">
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
