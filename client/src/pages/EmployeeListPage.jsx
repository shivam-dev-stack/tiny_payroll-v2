import { useState, useEffect, useCallback } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Plus, Edit2, Trash2 } from 'lucide-react';
import apiClient from '../api/apiClient';
import toast from 'react-hot-toast';
import EmployeeForm from '../components/EmployeeForm';
import Pagination from '../components/Pagination';

const EMPTY_PAGINATION = { page: 1, pageSize: 10, total: 0, totalPages: 0 };

export default function EmployeeListPage() {
  const { workspaceId } = useParams();
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [searchTerm, setSearchTerm] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [refreshTick, setRefreshTick] = useState(0);
  const [loaded, setLoaded] = useState({
    key: null,
    employees: [],
    pagination: EMPTY_PAGINATION,
  });
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchTerm.trim());
    }, 250);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  const requestKey = `${workspaceId}:${page}:${pageSize}:${debouncedSearch}:${refreshTick}`;
  const isLoading = loaded.key !== requestKey;
  const employees = loaded.employees;
  const pagination = loaded.pagination;

  useEffect(() => {
    let active = true;
    const params = { page, pageSize };
    if (debouncedSearch) {
      params.search = debouncedSearch;
    }

    apiClient
      .get('/api/employees', { params })
      .then((response) => {
        if (!Array.isArray(response.data.employees)) {
          throw new Error('Unexpected employees response from API');
        }
        if (active) {
          setLoaded({
            key: requestKey,
            employees: response.data.employees,
            pagination: response.data.pagination || {
              page,
              pageSize,
              total: response.data.employees.length,
              totalPages: response.data.employees.length > 0 ? 1 : 0,
            },
          });
        }
      })
      .catch((error) => {
        if (active) {
          console.error('Failed to load employees:', error);
          toast.error('Failed to load employees');
          setLoaded({
            key: requestKey,
            employees: [],
            pagination: { page, pageSize, total: 0, totalPages: 0 },
          });
        }
      });

    return () => {
      active = false;
    };
  }, [workspaceId, page, pageSize, debouncedSearch, requestKey]);

  const handleSearchChange = (value) => {
    setSearchTerm(value);
    setPage(1);
  };

  const handlePageSizeChange = (newSize) => {
    setPageSize(newSize);
    setPage(1);
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Are you sure you want to delete this employee?')) {
      return;
    }

    try {
      await apiClient.delete(`/api/employees/${id}`);
      toast.success('Employee deleted successfully');
      if (employees.length === 1 && page > 1) {
        setPage((current) => current - 1);
      } else {
        setRefreshTick((tick) => tick + 1);
      }
    } catch (error) {
      console.error('Failed to delete employee:', error);
      toast.error(error.response?.data?.message || 'Failed to delete employee');
    }
  };

  const handleFormSuccess = useCallback(() => {
    setShowForm(false);
    setEditingId(null);
    setRefreshTick((tick) => tick + 1);
  }, []);

  const handleFormCancel = useCallback(() => {
    setShowForm(false);
    setEditingId(null);
  }, []);

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-4 mb-8">
        <h1 className="text-3xl font-bold text-gray-900">Employees</h1>
        <button
          onClick={() => {
            setEditingId(null);
            setShowForm(true);
          }}
          className="flex items-center gap-2 bg-brand-600 text-white px-4 py-2 rounded-lg hover:bg-brand-700 transition-colors"
        >
          <Plus size={20} />
          Add Employee
        </button>
      </div>

      {/* Add/Edit Form Modal */}
      {showForm && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg shadow-xl max-w-2xl w-full max-h-[90vh] overflow-auto">
            <div className="sticky top-0 bg-white border-b border-gray-200 px-6 py-4 flex items-center justify-between">
              <h2 className="text-xl font-semibold text-gray-900">
                {editingId ? 'Edit Employee' : 'Add Employee'}
              </h2>
              <button
                onClick={handleFormCancel}
                className="text-gray-500 hover:text-gray-700"
              >
                ✕
              </button>
            </div>
            <div className="p-6">
              <EmployeeForm
                employeeId={editingId}
                onSuccess={handleFormSuccess}
                onCancel={handleFormCancel}
              />
            </div>
          </div>
        </div>
      )}

      {/* Search Bar */}
      <div className="mb-6">
        <input
          type="text"
          placeholder="Search by name, email, or designation..."
          value={searchTerm}
          onChange={(e) => handleSearchChange(e.target.value)}
          className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-brand-500 focus:border-transparent outline-none"
        />
      </div>

      {/* Employees List */}
      {isLoading ? (
        <div className="bg-white rounded-lg shadow p-8 text-center">
          <p className="text-gray-600">Loading employees...</p>
        </div>
      ) : employees.length === 0 ? (
        <div className="bg-white rounded-lg shadow p-12 text-center">
          <p className="text-gray-600 mb-4">
            {debouncedSearch ? 'No employees found matching your search' : 'No employees yet'}
          </p>
          {!debouncedSearch && (
            <button
              onClick={() => setShowForm(true)}
              className="text-brand-600 font-medium hover:underline"
            >
              Add your first employee
            </button>
          )}
        </div>
      ) : (
        <>
          <div className="bg-white rounded-lg shadow overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-gray-50 border-b border-gray-200">
                  <tr>
                    <th className="px-6 py-3 text-left text-sm font-semibold text-gray-900">
                      Name
                    </th>
                    <th className="px-6 py-3 text-left text-sm font-semibold text-gray-900">
                      Email
                    </th>
                    <th className="px-6 py-3 text-left text-sm font-semibold text-gray-900">
                      Designation
                    </th>
                    <th className="px-6 py-3 text-left text-sm font-semibold text-gray-900">
                      Base Salary
                    </th>
                    <th className="px-6 py-3 text-right text-sm font-semibold text-gray-900">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {employees.map((employee) => (
                    <tr key={employee.id} className="border-b border-gray-200 hover:bg-gray-50">
                      <td className="px-6 py-4 text-sm text-gray-900 font-medium whitespace-nowrap">
                        <Link
                          to={`/workspace/${workspaceId}/employees/${employee.id}`}
                          className="text-brand-600 hover:underline"
                        >
                          {employee.full_name}
                        </Link>
                      </td>
                      <td className="px-6 py-4 text-sm text-gray-600 whitespace-nowrap">{employee.email || '—'}</td>
                      <td className="px-6 py-4 text-sm text-gray-600 whitespace-nowrap">{employee.designation || '—'}</td>
                      <td className="px-6 py-4 text-sm text-gray-900 font-medium whitespace-nowrap">
                        ₹{Number(employee.base_salary).toLocaleString('en-IN')}
                      </td>
                      <td className="px-6 py-4 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            onClick={() => {
                              setEditingId(employee.id);
                              setShowForm(true);
                            }}
                            className="text-blue-600 hover:text-blue-700 p-1 rounded hover:bg-blue-50"
                            title="Edit"
                          >
                            <Edit2 size={18} />
                          </button>
                          <button
                            onClick={() => handleDelete(employee.id)}
                            className="text-red-600 hover:text-red-700 p-1 rounded hover:bg-red-50"
                            title="Delete"
                          >
                            <Trash2 size={18} />
                          </button>
                        </div>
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
