import { Plus, Eye, Lock } from 'lucide-react';
import { useNavigate, useParams } from 'react-router-dom';
import { useState, useEffect } from 'react';
import apiClient from '../api/apiClient';
import toast from 'react-hot-toast';
import { formatCurrency, formatMonthYear, parseLocalMonthDate } from '../utils/payrollCalculations';
import Pagination from '../components/Pagination';

const EMPTY_PAGINATION = { page: 1, pageSize: 10, total: 0, totalPages: 0 };

export default function PayrollListPage() {
  const navigate = useNavigate();
  const { workspaceId } = useParams();
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [loaded, setLoaded] = useState({
    key: null,
    payrolls: [],
    pagination: EMPTY_PAGINATION,
  });

  const requestKey = `${workspaceId}:${page}:${pageSize}`;
  const isLoading = loaded.key !== requestKey;
  const payrolls = loaded.payrolls;
  const pagination = loaded.pagination;

  useEffect(() => {
    let active = true;
    apiClient
      .get('/api/payroll/runs', { params: { page, pageSize } })
      .then((response) => {
        if (!Array.isArray(response.data.payrollRuns)) {
          throw new Error('Unexpected payroll runs response from API');
        }
        if (active) {
          setLoaded({
            key: requestKey,
            payrolls: response.data.payrollRuns,
            pagination: response.data.pagination || {
              page,
              pageSize,
              total: response.data.payrollRuns.length,
              totalPages: response.data.payrollRuns.length > 0 ? 1 : 0,
            },
          });
        }
      })
      .catch((error) => {
        console.error('Failed to load payroll runs:', error);
        if (active) {
          toast.error('Failed to load payroll runs');
          setLoaded({
            key: requestKey,
            payrolls: [],
            pagination: { page, pageSize, total: 0, totalPages: 0 },
          });
        }
      });

    return () => {
      active = false;
    };
  }, [workspaceId, page, pageSize, requestKey]);

  const handlePageSizeChange = (newSize) => {
    setPageSize(newSize);
    setPage(1);
  };

  const getStatusBadge = (status) => {
    const styles = {
      draft: 'bg-yellow-100 text-yellow-800',
      finalized: 'bg-green-100 text-green-800',
      locked: 'bg-gray-100 text-gray-800',
    };
    return styles[status] || 'bg-gray-100 text-gray-800';
  };

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-4 mb-8">
        <h1 className="text-3xl font-bold text-gray-900">Payroll Runs</h1>
        <button
          onClick={() => navigate('create')}
          className="flex items-center gap-2 bg-brand-600 text-white px-4 py-2 rounded-lg hover:bg-brand-700 transition-colors"
        >
          <Plus size={20} />
          New Payroll Run
        </button>
      </div>

      {isLoading ? (
        <div className="bg-white rounded-lg shadow p-12 text-center">
          <p className="text-gray-600">Loading payroll runs...</p>
        </div>
      ) : payrolls.length === 0 ? (
        <div className="bg-white rounded-lg shadow p-12 text-center">
          <p className="text-gray-600 mb-4">No payroll runs yet</p>
          <button
            onClick={() => navigate('create')}
            className="text-brand-600 font-medium hover:underline"
          >
            Create your first payroll run
          </button>
        </div>
      ) : (
        <>
          <div className="bg-white rounded-lg shadow overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-gray-50 border-b border-gray-200">
                  <tr>
                    <th className="px-6 py-3 text-left text-sm font-semibold text-gray-900">
                      Month
                    </th>
                    <th className="px-6 py-3 text-left text-sm font-semibold text-gray-900">
                      Status
                    </th>
                    <th className="px-6 py-3 text-left text-sm font-semibold text-gray-900">
                      Employees
                    </th>
                    <th className="px-6 py-3 text-right text-sm font-semibold text-gray-900">
                      Total Gross
                    </th>
                    <th className="px-6 py-3 text-right text-sm font-semibold text-gray-900">
                      Total Net
                    </th>
                    <th className="px-6 py-3 text-right text-sm font-semibold text-gray-900">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {payrolls.map((payroll) => (
                    <tr key={payroll.id} className="border-b border-gray-200 hover:bg-gray-50">
                      <td className="px-6 py-4 text-sm font-medium text-gray-900 whitespace-nowrap">
                        {formatMonthYear(parseLocalMonthDate(payroll.payroll_month))}
                      </td>
                      <td className="px-6 py-4 text-sm whitespace-nowrap">
                        <span className={`px-3 py-1 rounded-full text-xs font-medium ${getStatusBadge(payroll.locked ? 'locked' : payroll.status)}`}>
                          {payroll.status === 'draft' && !payroll.locked && 'Draft'}
                          {payroll.status === 'finalized' && !payroll.locked && 'Finalized'}
                          {payroll.locked && (
                            <span className="inline-flex items-center gap-1">
                              <Lock size={12} /> Finalized
                            </span>
                          )}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-sm text-gray-600 whitespace-nowrap">{payroll.employee_count}</td>
                      <td className="px-6 py-4 text-sm font-medium text-gray-900 text-right whitespace-nowrap">
                        {formatCurrency(payroll.total_gross_salary || 0)}
                      </td>
                      <td className="px-6 py-4 text-sm font-medium text-gray-900 text-right whitespace-nowrap">
                        {formatCurrency(payroll.total_net_salary || 0)}
                      </td>
                      <td className="px-6 py-4 text-right whitespace-nowrap">
                        <button
                          onClick={() => navigate(`/workspace/${workspaceId}/payroll/${payroll.id}`)}
                          className="text-blue-600 hover:text-blue-700 p-1 rounded hover:bg-blue-50 inline-flex items-center gap-1"
                          title="View"
                        >
                          <Eye size={18} />
                          View
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <Pagination
            page={pagination.page}
            pageSize={pagination.pageSize}
            total={pagination.total}
            totalPages={pagination.totalPages}
            onPageChange={setPage}
            onPageSizeChange={handlePageSizeChange}
          />
        </>
      )}
    </div>
  );
}
