import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { BarChart3, Users, FileText, Settings, X } from 'lucide-react';

const navItems = [
  { name: 'Dashboard', path: 'dashboard', icon: BarChart3 },
  { name: 'Employees', path: 'employees', icon: Users },
  { name: 'Payroll', path: 'payroll', icon: FileText },
  { name: 'Settings', path: 'settings', icon: Settings },
];

export default function Sidebar({ isOpen = false, onClose }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { workspaceId } = useParams();

  const handleNavigate = (target) => {
    navigate(target);
    onClose?.();
  };

  const navContent = (
    <div className="flex-1 overflow-y-auto py-6 px-4">
      <nav className="space-y-2">
        {navItems.map((item) => {
          const Icon = item.icon;
          const target = `/workspace/${workspaceId}/${item.path}`;
          const isActive =
            location.pathname === target ||
            location.pathname.startsWith(`${target}/`);

          return (
            <button
              key={item.path}
              type="button"
              onClick={() => handleNavigate(target)}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-medium transition-colors ${
                isActive
                  ? 'bg-brand-600 text-white'
                  : 'text-gray-300 hover:bg-gray-800 hover:text-white'
              }`}
            >
              <Icon size={20} />
              <span>{item.name}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );

  return (
    <>
      {/* Desktop sidebar */}
      <aside className="hidden md:flex md:flex-col w-64 shrink-0 bg-gray-900 text-white">
        {navContent}
      </aside>

      {/* Mobile drawer */}
      {isOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden" role="dialog" aria-modal="true">
          <div
            className="fixed inset-0 bg-black/50"
            onClick={onClose}
            aria-hidden="true"
          />
          <aside className="relative flex flex-col w-64 max-w-[80vw] bg-gray-900 text-white shadow-xl">
            <div className="flex items-center justify-between px-4 py-4 border-b border-gray-800">
              <span className="text-lg font-bold text-white">Payroll</span>
              <button
                type="button"
                onClick={onClose}
                className="p-1 rounded-lg text-gray-300 hover:bg-gray-800 hover:text-white"
                aria-label="Close navigation menu"
              >
                <X size={20} />
              </button>
            </div>
            {navContent}
          </aside>
        </div>
      )}
    </>
  );
}
