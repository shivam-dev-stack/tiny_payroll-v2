import { useNavigate } from 'react-router-dom';
import { LogOut, ChevronDown, Menu } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { useEffect, useRef, useState } from 'react';

export default function Navbar({ onToggleSidebar }) {
  const navigate = useNavigate();
  const { user, currentWorkspace, workspaces, logout, switchWorkspace } = useAuth();
  const [showWorkspaceMenu, setShowWorkspaceMenu] = useState(false);
  const [showUserMenu, setShowUserMenu] = useState(false);
  const menuContainerRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (menuContainerRef.current && !menuContainerRef.current.contains(event.target)) {
        setShowWorkspaceMenu(false);
        setShowUserMenu(false);
      }
    };
    const handleEscape = (event) => {
      if (event.key === 'Escape') {
        setShowWorkspaceMenu(false);
        setShowUserMenu(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, []);

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const handleSwitchWorkspace = (workspaceId) => {
    switchWorkspace(workspaceId);
    navigate(`/workspace/${workspaceId}/dashboard`);
    setShowWorkspaceMenu(false);
  };

  return (
    <nav className="bg-white border-b border-gray-200">
      <div className="px-6 py-4 flex items-center justify-between">
        {/* Logo and workspace name */}
        <div className="flex items-center gap-3">
          {onToggleSidebar && (
            <button
              type="button"
              onClick={onToggleSidebar}
              className="md:hidden p-2 -ml-2 rounded-lg text-gray-700 hover:bg-gray-100"
              aria-label="Toggle navigation menu"
            >
              <Menu size={22} />
            </button>
          )}
          <div className="text-2xl font-bold text-brand-600">Payroll</div>
          {currentWorkspace && (
            <div className="hidden md:block">
              <p className="text-sm text-gray-600">Workspace</p>
              <p className="font-semibold text-gray-900">{currentWorkspace.name}</p>
            </div>
          )}
        </div>

        {/* Right side menu */}
        <div ref={menuContainerRef} className="flex items-center gap-6">
          {/* Workspace switcher */}
          {workspaces.length > 1 && (
            <div className="relative">
              <button
                onClick={() => {
                  setShowWorkspaceMenu((open) => !open);
                  setShowUserMenu(false);
                }}
                className="flex items-center gap-2 text-gray-700 hover:text-gray-900 text-sm"
              >
                Switch <ChevronDown size={16} />
              </button>
              {showWorkspaceMenu && (
                <div className="absolute right-0 mt-2 w-48 bg-white border border-gray-200 rounded-lg shadow-lg z-50">
                  {workspaces.map((ws) => (
                    <button
                      key={ws.id}
                      onClick={() => handleSwitchWorkspace(ws.id)}
                      className={`w-full text-left px-4 py-2 text-sm ${
                        currentWorkspace?.id === ws.id
                          ? 'bg-brand-50 text-brand-600 font-medium'
                          : 'text-gray-700 hover:bg-gray-50'
                      }`}
                    >
                      {ws.name}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* User menu */}
          <div className="relative">
            <button
              onClick={() => {
                setShowUserMenu((open) => !open);
                setShowWorkspaceMenu(false);
              }}
              className="flex items-center gap-2 text-gray-700 hover:text-gray-900"
            >
              <div className="w-8 h-8 rounded-full bg-brand-600 flex items-center justify-center text-white text-sm font-medium">
                {user?.fullName?.charAt(0).toUpperCase()}
              </div>
              <ChevronDown size={16} />
            </button>
            {showUserMenu && (
              <div className="absolute right-0 mt-2 w-48 bg-white border border-gray-200 rounded-lg shadow-lg z-50">
                <div className="px-4 py-3 border-b border-gray-200">
                  <p className="text-sm font-medium text-gray-900">{user?.fullName}</p>
                  <p className="text-xs text-gray-600">{user?.email}</p>
                </div>
                <button
                  onClick={handleLogout}
                  className="w-full text-left px-4 py-2 text-sm text-red-600 hover:bg-red-50 flex items-center gap-2"
                >
                  <LogOut size={16} /> Logout
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </nav>
  );
}
