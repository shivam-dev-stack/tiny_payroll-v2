import { useNavigate } from 'react-router-dom';
import { LogOut } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';

export default function WorkspaceSelectorPage() {
  const navigate = useNavigate();
  const { workspaces, user, logout, switchWorkspace } = useAuth();

  const handleSelectWorkspace = (workspaceId) => {
    switchWorkspace(workspaceId);
    navigate(`/workspace/${workspaceId}/dashboard`);
  };

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-brand-600 to-brand-900 flex items-center justify-center px-4">
      <div className="w-full max-w-2xl">
        {/* Header */}
        <div className="text-center mb-12 text-white">
          <h1 className="text-4xl font-bold mb-2">Welcome back, {user?.fullName}!</h1>
          <p className="text-brand-100">Select a workspace to continue</p>
        </div>

        {/* Workspaces Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
          {workspaces.map((workspace) => (
            <button
              key={workspace.id}
              onClick={() => handleSelectWorkspace(workspace.id)}
              className="bg-white rounded-lg shadow-lg p-8 hover:shadow-xl transition-shadow text-left group"
            >
              <div className="flex items-start justify-between mb-4">
                <div className="w-12 h-12 rounded-lg bg-brand-100 flex items-center justify-center group-hover:bg-brand-200 transition-colors">
                  <span className="text-brand-600 font-bold text-lg">
                    {workspace.name.charAt(0).toUpperCase()}
                  </span>
                </div>
              </div>
              <h3 className="text-lg font-semibold text-gray-900 mb-1">{workspace.name}</h3>
              <p className="text-sm text-gray-600 mb-4">Click to enter this workspace</p>
              {workspace.created_at && !Number.isNaN(new Date(workspace.created_at).getTime()) && (
                <div className="text-xs text-gray-500">
                  Created: {new Date(workspace.created_at).toLocaleDateString()}
                </div>
              )}
            </button>
          ))}
        </div>

        {/* Logout button */}
        <div className="flex justify-center">
          <button
            onClick={handleLogout}
            className="flex items-center gap-2 text-white hover:text-brand-100 font-medium transition-colors"
          >
            <LogOut size={20} />
            Logout
          </button>
        </div>
      </div>
    </div>
  );
}
