import { useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useState, useEffect } from 'react';
import apiClient from '../api/apiClient';
import toast from 'react-hot-toast';
import { formatCurrency } from '../utils/payrollCalculations';

export default function EmployeeDetailPage() {
  const navigate = useNavigate();
  const { employeeId } = useParams();
  const [loadedEmployee, setLoadedEmployee] = useState({
    id: null,
    employee: null,
  });
  const isLoading = loadedEmployee.id !== employeeId;
  const employee = loadedEmployee.employee;

  useEffect(() => {
    let active = true;
    const fetchEmployee = async () => {
      try {
        const response = await apiClient.get(`/api/employees/${employeeId}`);
        if (active) {
          setLoadedEmployee({ id: employeeId, employee: response.data.employee });
        }
      } catch (error) {
        if (active) {
          console.error('Failed to load employee:', error);
          toast.error('Failed to load employee');
          navigate(-1);
        }
      }
    };

    fetchEmployee();
    return () => {
      active = false;
    };
  }, [employeeId, navigate]);

  if (isLoading) {
    return (
      <div className="p-8 text-center">
        <p className="text-gray-600">Loading employee...</p>
      </div>
    );
  }

  if (!employee) {
    return (
      <div className="p-8 text-center">
        <p className="text-gray-600">Employee not found</p>
      </div>
    );
  }

  return (
    <div>
      <button
        onClick={() => navigate(-1)}
        className="flex items-center gap-2 text-brand-600 hover:text-brand-700 mb-6 font-medium"
      >
        <ArrowLeft size={20} />
        Back
      </button>

      <h1 className="text-3xl font-bold text-gray-900 mb-8">{employee.full_name}</h1>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Main Details */}
        <div className="lg:col-span-2 bg-white rounded-lg shadow p-6">
          <h2 className="text-xl font-semibold text-gray-900 mb-6">Employee Information</h2>

          <div className="space-y-6">
            {/* Basic Info */}
            <div>
              <h3 className="text-sm font-semibold text-gray-600 uppercase mb-4">Basic Information</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <p className="text-gray-600 text-sm">Name</p>
                  <p className="font-medium text-gray-900">{employee.full_name}</p>
                </div>
                <div>
                  <p className="text-gray-600 text-sm">Email</p>
                  <p className="font-medium text-gray-900">{employee.email}</p>
                </div>
                <div>
                  <p className="text-gray-600 text-sm">Designation</p>
                  <p className="font-medium text-gray-900">{employee.designation}</p>
                </div>
                <div>
                  <p className="text-gray-600 text-sm">Base Salary</p>
                  <p className="font-medium text-gray-900">{formatCurrency(employee.base_salary)}</p>
                </div>
                <div>
                  <p className="text-gray-600 text-sm">Joining Date</p>
                  <p className="font-medium text-gray-900">
                    {new Date(employee.joining_date).toLocaleDateString('en-IN')}
                  </p>
                </div>
                {employee.dob && (
                  <div>
                    <p className="text-gray-600 text-sm">Date of Birth</p>
                    <p className="font-medium text-gray-900">
                      {new Date(employee.dob).toLocaleDateString('en-IN')}
                    </p>
                  </div>
                )}
              </div>
            </div>

            {/* Statutory Info */}
            <div className="border-t pt-6">
              <h3 className="text-sm font-semibold text-gray-600 uppercase mb-4">Statutory Information</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {employee.pan && (
                  <div>
                    <p className="text-gray-600 text-sm">PAN</p>
                    <p className="font-medium text-gray-900">{employee.pan}</p>
                  </div>
                )}
                {employee.uan && (
                  <div>
                    <p className="text-gray-600 text-sm">UAN</p>
                    <p className="font-medium text-gray-900">{employee.uan}</p>
                  </div>
                )}
                {employee.esic_id && (
                  <div>
                    <p className="text-gray-600 text-sm">ESIC ID</p>
                    <p className="font-medium text-gray-900">{employee.esic_id}</p>
                  </div>
                )}
                {employee.bank_account && (
                  <div>
                    <p className="text-gray-600 text-sm">Bank Account</p>
                    <p className="font-medium text-gray-900">••••••••••{employee.bank_account.slice(-4)}</p>
                  </div>
                )}
                {employee.ifsc && (
                  <div>
                    <p className="text-gray-600 text-sm">IFSC Code</p>
                    <p className="font-medium text-gray-900">{employee.ifsc}</p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Sidebar */}
        <div>
          {/* Leave Balance - Coming in Phase 4 */}
          <div className="bg-white rounded-lg shadow p-6 mb-6">
            <h3 className="font-semibold text-gray-900 mb-4">Leave Balance</h3>
            <p className="text-gray-600 text-sm">Leave tracking coming in Phase 4</p>
          </div>

          {/* Quick Actions */}
          <div className="bg-white rounded-lg shadow p-6">
            <h3 className="font-semibold text-gray-900 mb-4">Quick Actions</h3>
            <div className="space-y-2">
              <button
                onClick={() => navigate(`/workspace/${window.location.pathname.split('/')[2]}/employees/${employeeId}/edit`)}
                className="w-full text-left px-4 py-2 text-blue-600 hover:bg-blue-50 rounded-lg text-sm font-medium"
              >
                Edit Employee
              </button>
              <button
                className="w-full text-left px-4 py-2 text-blue-600 hover:bg-blue-50 rounded-lg text-sm font-medium"
              >
                View Payslips
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
