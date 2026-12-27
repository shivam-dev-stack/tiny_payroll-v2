import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { BarChart3, Users, FileText, Settings } from 'lucide-react';

const navItems = [
  { name: 'Dashboard', path: 'dashboard', icon: BarChart3 },
  { name: 'Employees', path: 'employees', icon: Users },
  { name: 'Payroll', path: 'payroll', icon: FileText },
  { name: 'Settings', path: 'settings', icon: Settings },
];

export default function Sidebar() {
  const navigate = useNavigate();
  const location = useLocation();
  const { workspaceId } = useParams();

  return (
    <aside className="hidden md:flex md:flex-col w-64 bg-gray-900 text-white">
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
                onClick={() => navigate(target)}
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
    </aside>
  );
}
