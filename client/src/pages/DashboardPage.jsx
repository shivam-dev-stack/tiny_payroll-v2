import { useEffect, useState } from 'react';
import { BarChart3, Users, FileText, DollarSign } from 'lucide-react';
import { useNavigate, useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import apiClient from '../api/apiClient';
import { formatCurrency, formatMonthYear, parseLocalMonthDate } from '../utils/payrollCalculations';

export default function DashboardPage() {
  const navigate = useNavigate();
  const { workspaceId } = useParams();
  const [stats, setStats] = useState({
    totalEmployees: 0,
    totalPayrollRuns: 0,
    lastPayrollGross: 0,
    lastPayrollNet: 0,
  });
  const [recentPayrolls, setRecentPayrolls] = useState([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const fetchStats = async () => {
      setIsLoading(true);
      try {
        const [empResponse, payrollResponse] = await Promise.all([
          apiClient.get('/api/employees'),
          apiClient.get('/api/payroll/runs'),
        ]);

        const employees = empResponse.data.employees;
        const payrolls = payrollResponse.data.payrollRuns;
        if (!Array.isArray(employees) || !Array.isArray(payrolls)) {
          throw new Error('Unexpected dashboard response from API');
        }

        let lastPayrollGross = 0;
        let lastPayrollNet = 0;

        if (payrolls.length > 0) {
          const lastPayroll = payrolls[0];
          lastPayrollGross = Number(lastPayroll.total_gross_salary || 0);
          lastPayrollNet = Number(lastPayroll.total_net_salary || 0);
        }

        if (active) {
          setStats({
            totalEmployees: employees.length,
            totalPayrollRuns: payrolls.length,
            lastPayrollGross,
            lastPayrollNet,
          });
          setRecentPayrolls(payrolls.slice(0, 5));
        }
      } catch (error) {
        if (active) {
          console.error('Failed to load dashboard stats:', error);
          toast.error('Failed to load dashboard data');
        }
      } finally {
        if (active) setIsLoading(false);
      }
    };

    fetchStats();
    return () => {
      active = false;
    };
  }, [workspaceId]);

  const statCards = [
    {
      label: 'Total Employees',
      value: stats.totalEmployees,
      icon: Users,
      color: 'text-blue-600',
      bgColor: 'bg-blue-50',
    },
    {
      label: 'Payroll Runs',
      value: stats.totalPayrollRuns,
      icon: FileText,
      color: 'text-green-600',
      bgColor: 'bg-green-50',
    },
    {
      label: 'Last Payroll Gross',
      value: formatCurrency(stats.lastPayrollGross),
      icon: DollarSign,
      color: 'text-purple-600',
      bgColor: 'bg-purple-50',
      isSmall: true,
    },
    {
      label: 'Last Payroll Net',
      value: formatCurrency(stats.lastPayrollNet),
      icon: BarChart3,
      color: 'text-orange-600',
      bgColor: 'bg-orange-50',
      isSmall: true,
    },
  ];

  return (
    <div>
      <h1 className="text-3xl font-bold text-gray-900 mb-8">Dashboard</h1>

      {/* Stats Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
        {statCards.map((stat, idx) => {
          const Icon = stat.icon;
          return (
            <div
              key={idx}
              className={`${stat.bgColor} rounded-lg shadow p-6 border-l-4 border-brand-600`}
            >
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-gray-600 text-sm font-medium">{stat.label}</p>
                  <p className={`${stat.isSmall ? 'text-lg' : 'text-2xl'} font-bold text-gray-900 mt-2`}>
                    {stat.value}
                  </p>
                </div>
                <Icon className={`${stat.color}`} size={32} opacity={0.2} />
              </div>
            </div>
          );
        })}
      </div>

      {/* Quick Actions */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
        {/* Quick Links */}
        <div className="bg-white rounded-lg shadow p-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">Quick Actions</h2>
          <div className="space-y-2">
            <button
              onClick={() => navigate(`/workspace/${workspaceId}/employees`)}
              className="w-full text-left px-4 py-3 rounded-lg hover:bg-gray-50 text-blue-600 font-medium transition-colors"
            >
              → Manage Employees
            </button>
            <button
              onClick={() => navigate(`/workspace/${workspaceId}/payroll`)}
              className="w-full text-left px-4 py-3 rounded-lg hover:bg-gray-50 text-green-600 font-medium transition-colors"
            >
              → View Payroll Runs
            </button>
            <button
              onClick={() => navigate(`/workspace/${workspaceId}/payroll/create`)}
              className="w-full text-left px-4 py-3 rounded-lg hover:bg-gray-50 text-purple-600 font-medium transition-colors"
            >
              → Create New Payroll
            </button>
            <button
              onClick={() => navigate(`/workspace/${workspaceId}/settings`)}
              className="w-full text-left px-4 py-3 rounded-lg hover:bg-gray-50 text-orange-600 font-medium transition-colors"
            >
              → Workspace Settings
            </button>
          </div>
        </div>

        {/* Getting Started */}
        <div className="bg-blue-50 border border-blue-200 rounded-lg p-6">
          <h2 className="text-lg font-semibold text-blue-900 mb-4">Getting Started</h2>
          <ol className="text-sm text-blue-800 space-y-2">
            <li>
              <strong>1.</strong> Add employees from the Employees page
            </li>
            <li>
              <strong>2.</strong> Configure payroll settings (PF %, Tax regime)
            </li>
            <li>
              <strong>3.</strong> Create a payroll run for the current month
            </li>
            <li>
              <strong>4.</strong> Review calculations and finalize the payroll
            </li>
            <li>
              <strong>5.</strong> Download payslips for distribution
            </li>
          </ol>
        </div>
      </div>

      {/* Recent Payroll Runs */}
      <div className="bg-white rounded-lg shadow">
        <div className="px-6 py-4 border-b border-gray-200">
          <h2 className="text-lg font-semibold text-gray-900">Recent Payroll Runs</h2>
        </div>

        {isLoading ? (
          <div className="p-6 text-center text-gray-600">Loading...</div>
        ) : recentPayrolls.length === 0 ? (
          <div className="p-6 text-center text-gray-600">
            No payroll runs yet.{' '}
            <button
              onClick={() => navigate('../payroll/create')}
              className="text-brand-600 hover:underline font-medium"
            >
              Create one now
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50 border-b border-gray-200">
                <tr>
                  <th className="px-6 py-3 text-left text-sm font-semibold text-gray-900">Month</th>
                  <th className="px-6 py-3 text-left text-sm font-semibold text-gray-900">Status</th>
                  <th className="px-6 py-3 text-left text-sm font-semibold text-gray-900">Employees</th>
                  <th className="px-6 py-3 text-right text-sm font-semibold text-gray-900">Total Gross</th>
                  <th className="px-6 py-3 text-right text-sm font-semibold text-gray-900">Total Net</th>
                  <th className="px-6 py-3 text-center text-sm font-semibold text-gray-900">Action</th>
                </tr>
              </thead>
              <tbody>
                {recentPayrolls.map((payroll) => {
                  return (
                    <tr key={payroll.id} className="border-b border-gray-200 hover:bg-gray-50">
                      <td className="px-6 py-4 text-sm font-medium text-gray-900">
                        {formatMonthYear(parseLocalMonthDate(payroll.payroll_month))}
                      </td>
                      <td className="px-6 py-4 text-sm">
                        <span
                          className={`px-3 py-1 rounded-full text-xs font-medium ${
                            payroll.status === 'draft'
                              ? 'bg-yellow-100 text-yellow-800'
                              : 'bg-green-100 text-green-800'
                          }`}
                        >
                          {payroll.status === 'draft' ? 'Draft' : 'Finalized'}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-sm text-gray-600">{payroll.employee_count}</td>
                      <td className="px-6 py-4 text-sm font-medium text-gray-900 text-right">
                        {formatCurrency(payroll.total_gross_salary)}
                      </td>
                      <td className="px-6 py-4 text-sm font-medium text-gray-900 text-right">
                        {formatCurrency(payroll.total_net_salary)}
                      </td>
                      <td className="px-6 py-4 text-center">
                        <button
                          onClick={() => navigate(`/workspace/${workspaceId}/payroll/${payroll.id}`)}
                          className="text-blue-600 hover:text-blue-700 text-sm font-medium"
                        >
                          View
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
