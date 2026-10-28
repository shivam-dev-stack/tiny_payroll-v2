import { useState, useEffect } from 'react';
import apiClient from '../api/apiClient';
import toast from 'react-hot-toast';
import { calculatePayroll, formatCurrency } from '../utils/payrollCalculations';
import { Edit2, X } from 'lucide-react';

export default function PayrollForm({ onSuccess, onCancel }) {
  const [month, setMonth] = useState(new Date().toISOString().split('T')[0].slice(0, 7)); // YYYY-MM
  const [settings, setSettings] = useState(null);
  const [payrollItems, setPayrollItems] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [editValues, setEditValues] = useState({});

  // Fetch employees and settings on mount or when month changes
  useEffect(() => {
    const fetchData = async () => {
      setIsLoading(true);
      try {
        const [empResponse, settingsResponse] = await Promise.all([
          apiClient.get('/api/employees'),
          apiClient.get('/api/payroll-settings'),
        ]);

        const loadedEmployees = empResponse.data.employees;
        const loadedSettings = settingsResponse.data.settings;
        if (!Array.isArray(loadedEmployees) || !loadedSettings) {
          throw new Error('Unexpected employees or payroll settings response from API');
        }
        setSettings(loadedSettings);

        // Calculate payroll for all employees
        if (loadedEmployees.length > 0) {
          const items = loadedEmployees.map((emp) =>
            calculatePayroll(emp, loadedSettings)
          );
          setPayrollItems(items);
        }
      } catch (error) {
        console.error('Failed to load employees or settings:', error);
        toast.error('Failed to load employees or settings');
      } finally {
        setIsLoading(false);
      }
    };

    if (month) {
      fetchData();
    }
  }, [month]);

  const handleEdit = (item) => {
    setEditingId(item.employee_id);
    setEditValues({ ...item });
  };

  const handleEditChange = (field, value) => {
    setEditValues((prev) => ({
      ...prev,
      [field]: parseFloat(value) || 0,
    }));
  };

  const handleSaveEdit = () => {
    const updated = payrollItems.map((item) =>
      item.employee_id === editingId
        ? {
            ...editValues,
            net_salary: Math.round(
              (editValues.base_salary - editValues.pf - editValues.esic - editValues.income_tax) * 100
            ) / 100,
          }
        : item
    );
    setPayrollItems(updated);
    setEditingId(null);
    setEditValues({});
  };

  const handleCancel = () => {
    setEditingId(null);
    setEditValues({});
  };

  const handleSubmit = async () => {
    if (!month) {
      toast.error('Please select a month');
      return;
    }

    if (payrollItems.length === 0) {
      toast.error('No employees found');
      return;
    }

    setIsSubmitting(true);
    try {
      const [year, monthNum] = month.split('-');
      const payload = {
        payrollMonth: `${year}-${monthNum}`,
        items: payrollItems.map((item) => ({
          employeeId: item.employee_id,
        })),
      };

      const response = await apiClient.post('/api/payroll/runs', payload);
      toast.success('Payroll run created successfully');
      onSuccess(response.data);
    } catch (error) {
      const message = error.response?.data?.message || 'Failed to create payroll run';
      console.error('Failed to create payroll run:', error);
      toast.error(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isLoading) {
    return (
      <div className="p-8 text-center">
        <p className="text-gray-600">Loading employees and settings...</p>
      </div>
    );
  }

  if (!settings) {
    return (
      <div className="p-8 text-center">
        <p className="text-gray-600">Unable to load payroll settings</p>
      </div>
    );
  }

  const totalGross = payrollItems.reduce((sum, item) => sum + item.gross_salary, 0);
  const totalPF = payrollItems.reduce((sum, item) => sum + item.pf, 0);
  const totalESIC = payrollItems.reduce((sum, item) => sum + item.esic, 0);
  const totalTax = payrollItems.reduce((sum, item) => sum + item.income_tax, 0);
  const totalDeductions = payrollItems.reduce((sum, item) => sum + item.total_deductions, 0);
  const totalNet = payrollItems.reduce((sum, item) => sum + item.net_salary, 0);

  return (
    <form onSubmit={(e) => { e.preventDefault(); handleSubmit(); }} className="space-y-6">
      {/* Month Selection */}
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-2">
          Payroll Month *
        </label>
        <input
          type="month"
          value={month}
          onChange={(e) => setMonth(e.target.value)}
          className="input-base"
          disabled={isSubmitting}
        />
      </div>

      {/* Settings Info */}
      <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 text-sm">
        <p className="text-blue-900">
          <strong>Settings:</strong> PF {settings.pf_percentage}% | ESIC {settings.esic_percentage}% | Tax Regime: {settings.tax_regime}
        </p>
      </div>

      {/* Payroll Items Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-sm border-collapse">
          <thead className="bg-gray-100 border border-gray-300">
            <tr>
              <th className="border border-gray-300 px-3 py-2 text-left font-semibold">Employee</th>
              <th className="border border-gray-300 px-3 py-2 text-right font-semibold">Base Salary</th>
              <th className="border border-gray-300 px-3 py-2 text-right font-semibold">PF</th>
              <th className="border border-gray-300 px-3 py-2 text-right font-semibold">ESIC</th>
              <th className="border border-gray-300 px-3 py-2 text-right font-semibold">Tax</th>
              <th className="border border-gray-300 px-3 py-2 text-right font-semibold">Net Salary</th>
              <th className="border border-gray-300 px-3 py-2 text-center font-semibold">Actions</th>
            </tr>
          </thead>
          <tbody>
            {payrollItems.map((item) => (
              <tr key={item.employee_id} className="border border-gray-300 hover:bg-gray-50">
                {editingId === item.employee_id ? (
                  <>
                    <td className="border border-gray-300 px-3 py-2">{item.employee_name}</td>
                    <td className="border border-gray-300 px-3 py-2 text-right">
                      <input
                        type="number"
                        value={editValues.base_salary}
                        onChange={(e) => handleEditChange('base_salary', e.target.value)}
                        className="w-24 px-2 py-1 border border-gray-300 rounded text-right text-xs"
                      />
                    </td>
                    <td className="border border-gray-300 px-3 py-2 text-right">
                      <input
                        type="number"
                        value={editValues.pf}
                        onChange={(e) => handleEditChange('pf', e.target.value)}
                        className="w-20 px-2 py-1 border border-gray-300 rounded text-right text-xs"
                        step="0.01"
                      />
                    </td>
                    <td className="border border-gray-300 px-3 py-2 text-right">
                      <input
                        type="number"
                        value={editValues.esic}
                        onChange={(e) => handleEditChange('esic', e.target.value)}
                        className="w-20 px-2 py-1 border border-gray-300 rounded text-right text-xs"
                        step="0.01"
                      />
                    </td>
                    <td className="border border-gray-300 px-3 py-2 text-right">
                      <input
                        type="number"
                        value={editValues.income_tax}
                        onChange={(e) => handleEditChange('income_tax', e.target.value)}
                        className="w-20 px-2 py-1 border border-gray-300 rounded text-right text-xs"
                        step="0.01"
                      />
                    </td>
                    <td className="border border-gray-300 px-3 py-2 text-right font-medium">
                      {formatCurrency(editValues.base_salary - editValues.pf - editValues.esic - editValues.income_tax)}
                    </td>
                    <td className="border border-gray-300 px-3 py-2 text-center space-x-1">
                      <button
                        type="button"
                        onClick={handleSaveEdit}
                        className="text-green-600 hover:text-green-700 font-semibold text-xs"
                      >
                        Save
                      </button>
                      <button
                        type="button"
                        onClick={handleCancel}
                        className="text-gray-600 hover:text-gray-700"
                      >
                        <X size={14} />
                      </button>
                    </td>
                  </>
                ) : (
                  <>
                    <td className="border border-gray-300 px-3 py-2">{item.employee_name}</td>
                    <td className="border border-gray-300 px-3 py-2 text-right">{formatCurrency(item.base_salary)}</td>
                    <td className="border border-gray-300 px-3 py-2 text-right">{formatCurrency(item.pf)}</td>
                    <td className="border border-gray-300 px-3 py-2 text-right">{formatCurrency(item.esic)}</td>
                    <td className="border border-gray-300 px-3 py-2 text-right">{formatCurrency(item.income_tax)}</td>
                    <td className="border border-gray-300 px-3 py-2 text-right font-medium">{formatCurrency(item.net_salary)}</td>
                    <td className="border border-gray-300 px-3 py-2 text-center">
                      <button
                        type="button"
                        onClick={() => handleEdit(item)}
                        className="text-blue-600 hover:text-blue-700 p-1"
                        title="Edit"
                      >
                        <Edit2 size={16} />
                      </button>
                    </td>
                  </>
                )}
              </tr>
            ))}
          </tbody>
          <tfoot className="bg-gray-100 border border-gray-300 font-bold">
            <tr>
              <td className="border border-gray-300 px-3 py-2">TOTAL</td>
              <td className="border border-gray-300 px-3 py-2 text-right">{formatCurrency(totalGross)}</td>
              <td className="border border-gray-300 px-3 py-2 text-right">{formatCurrency(totalPF)}</td>
              <td className="border border-gray-300 px-3 py-2 text-right">{formatCurrency(totalESIC)}</td>
              <td className="border border-gray-300 px-3 py-2 text-right">{formatCurrency(totalTax)}</td>
              <td className="border border-gray-300 px-3 py-2 text-right">{formatCurrency(totalNet)}</td>
              <td className="border border-gray-300 px-3 py-2"></td>
            </tr>
          </tfoot>
        </table>
      </div>

      {/* Summary */}
      <div className="grid grid-cols-2 md:grid-cols-3 gap-4 p-4 bg-gray-50 rounded-lg">
        <div>
          <p className="text-gray-600 text-sm">Total Gross</p>
          <p className="font-bold text-lg">{formatCurrency(totalGross)}</p>
        </div>
        <div>
          <p className="text-gray-600 text-sm">Total Deductions</p>
          <p className="font-bold text-lg text-red-600">{formatCurrency(totalDeductions)}</p>
        </div>
        <div>
          <p className="text-gray-600 text-sm">Total Net</p>
          <p className="font-bold text-lg text-green-600">{formatCurrency(totalNet)}</p>
        </div>
        <div>
          <p className="text-gray-600 text-sm">Total PF</p>
          <p className="font-bold">{formatCurrency(totalPF)}</p>
        </div>
        <div>
          <p className="text-gray-600 text-sm">Total ESIC</p>
          <p className="font-bold">{formatCurrency(totalESIC)}</p>
        </div>
        <div>
          <p className="text-gray-600 text-sm">Total Tax</p>
          <p className="font-bold">{formatCurrency(totalTax)}</p>
        </div>
      </div>

      {/* Actions */}
      <div className="flex gap-3 justify-end pt-6 border-t">
        <button
          type="button"
          onClick={onCancel}
          disabled={isSubmitting}
          className="px-4 py-2 border border-gray-300 rounded-lg text-gray-700 font-medium hover:bg-gray-50 disabled:opacity-50"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={isSubmitting || payrollItems.length === 0}
          className="px-4 py-2 bg-brand-600 text-white rounded-lg font-medium hover:bg-brand-700 disabled:opacity-50"
        >
          {isSubmitting ? 'Creating...' : 'Create Payroll Run'}
        </button>
      </div>
    </form>
  );
}
