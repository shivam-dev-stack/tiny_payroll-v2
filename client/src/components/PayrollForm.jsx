import { useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import apiClient from '../api/apiClient';
import toast from 'react-hot-toast';
import { calculatePayroll, formatCurrency } from '../utils/payrollCalculations';
import { Edit2, X } from 'lucide-react';

function getCurrentLocalMonth() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

export default function PayrollForm({ onSuccess, onCancel }) {
  const { workspaceId } = useParams();
  const [month, setMonth] = useState(getCurrentLocalMonth);
  const [employees, setEmployees] = useState([]);
  const [settings, setSettings] = useState(null);
  const [payrollItems, setPayrollItems] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [editValues, setEditValues] = useState({});

  // Fetch employees and settings once per workspace (does not wipe edits when month changes)
  useEffect(() => {
    let active = true;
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
        if (!active) return;

        setEmployees(loadedEmployees);
        setSettings(loadedSettings);
        setPayrollItems(
          loadedEmployees.map((emp) => calculatePayroll(emp, loadedSettings))
        );
      } catch (error) {
        if (active) {
          console.error('Failed to load employees or settings:', error);
          toast.error('Failed to load employees or settings');
        }
      } finally {
        if (active) setIsLoading(false);
      }
    };

    fetchData();
    return () => {
      active = false;
    };
  }, [workspaceId]);

  const handleEdit = (item) => {
    setEditingId(item.employee_id);
    setEditValues({
      loss_of_pay_days: item.loss_of_pay_days || 0,
      overtime_hours: item.overtime_hours || 0,
      festival_bonus: item.festival_bonus || 0,
      other_bonus: item.other_bonus || 0,
      other_deductions: item.other_deductions || 0,
    });
  };

  const handleEditChange = (field, value) => {
    const parsed = parseFloat(value);
    setEditValues((prev) => ({
      ...prev,
      [field]: Number.isFinite(parsed) && parsed >= 0 ? parsed : 0,
    }));
  };

  const handleSaveEdit = () => {
    const employee = employees.find((emp) => emp.id === editingId);
    if (!employee || !settings) return;

    const recalculated = calculatePayroll(employee, settings, {
      workingDays: Number(settings.working_days_per_month || 26),
      lossOfPayDays: editValues.loss_of_pay_days,
      overtimeHours: editValues.overtime_hours,
      festivalBonus: editValues.festival_bonus,
      otherBonus: editValues.other_bonus,
      otherDeductions: editValues.other_deductions,
    });

    setPayrollItems((current) =>
      current.map((item) =>
        item.employee_id === editingId ? recalculated : item
      )
    );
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

    if (editingId) {
      toast.error('Please save or cancel the open row edit before submitting');
      return;
    }

    setIsSubmitting(true);
    try {
      const [year, monthNum] = month.split('-');
      const payload = {
        payrollMonth: `${year}-${monthNum}`,
        items: payrollItems.map((item) => ({
          employeeId: item.employee_id,
          workingDays: Number(item.working_days || settings.working_days_per_month || 26),
          lossOfPayDays: Number(item.loss_of_pay_days || 0),
          overtimeHours: Number(item.overtime_hours || 0),
          festivalBonus: Number(item.festival_bonus || 0),
          otherBonus: Number(item.other_bonus || 0),
          otherDeductions: Number(item.other_deductions || 0),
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

  const totalGross = payrollItems.reduce((sum, item) => sum + Number(item.gross_salary || 0), 0);
  const totalPF = payrollItems.reduce((sum, item) => sum + Number(item.pf || 0), 0);
  const totalESIC = payrollItems.reduce((sum, item) => sum + Number(item.esic || 0), 0);
  const totalTax = payrollItems.reduce((sum, item) => sum + Number(item.income_tax || 0), 0);
  const totalDeductions = payrollItems.reduce((sum, item) => sum + Number(item.total_deductions || 0), 0);
  const totalNet = payrollItems.reduce((sum, item) => sum + Number(item.net_salary || 0), 0);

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
          <strong>Settings:</strong> PF {settings.pf_percentage}% | ESIC {settings.esic_percentage}% | Working Days: {settings.working_days_per_month} | Tax Regime: {settings.tax_regime}
        </p>
      </div>

      {/* Payroll Items Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-sm border-collapse">
          <thead className="bg-gray-100 border border-gray-300">
            <tr>
              <th className="border border-gray-300 px-3 py-2 text-left font-semibold">Employee</th>
              <th className="border border-gray-300 px-3 py-2 text-right font-semibold">LOP Days</th>
              <th className="border border-gray-300 px-3 py-2 text-right font-semibold">OT Hrs</th>
              <th className="border border-gray-300 px-3 py-2 text-right font-semibold">Bonus</th>
              <th className="border border-gray-300 px-3 py-2 text-right font-semibold">Other Ded.</th>
              <th className="border border-gray-300 px-3 py-2 text-right font-semibold">Gross</th>
              <th className="border border-gray-300 px-3 py-2 text-right font-semibold">PF</th>
              <th className="border border-gray-300 px-3 py-2 text-right font-semibold">ESIC</th>
              <th className="border border-gray-300 px-3 py-2 text-right font-semibold">Tax</th>
              <th className="border border-gray-300 px-3 py-2 text-right font-semibold">Net</th>
              <th className="border border-gray-300 px-3 py-2 text-center font-semibold">Actions</th>
            </tr>
          </thead>
          <tbody>
            {payrollItems.length === 0 ? (
              <tr>
                <td colSpan={11} className="border border-gray-300 px-3 py-6 text-center text-gray-600">
                  No active employees found. Add employees before creating a payroll run.
                </td>
              </tr>
            ) : (
              payrollItems.map((item) => {
                const combinedBonus = Number(item.festival_bonus || 0) + Number(item.other_bonus || 0);
                return (
                  <tr key={item.employee_id} className="border border-gray-300 hover:bg-gray-50">
                    {editingId === item.employee_id ? (
                      <>
                        <td className="border border-gray-300 px-3 py-2">{item.employee_name}</td>
                        <td className="border border-gray-300 px-3 py-2 text-right">
                          <input
                            type="number"
                            min="0"
                            step="0.5"
                            value={editValues.loss_of_pay_days}
                            onChange={(e) => handleEditChange('loss_of_pay_days', e.target.value)}
                            className="w-16 px-2 py-1 border border-gray-300 rounded text-right text-xs"
                          />
                        </td>
                        <td className="border border-gray-300 px-3 py-2 text-right">
                          <input
                            type="number"
                            min="0"
                            step="0.5"
                            value={editValues.overtime_hours}
                            onChange={(e) => handleEditChange('overtime_hours', e.target.value)}
                            className="w-16 px-2 py-1 border border-gray-300 rounded text-right text-xs"
                          />
                        </td>
                        <td className="border border-gray-300 px-3 py-2 text-right">
                          <input
                            type="number"
                            min="0"
                            step="1"
                            value={editValues.other_bonus}
                            onChange={(e) => handleEditChange('other_bonus', e.target.value)}
                            className="w-20 px-2 py-1 border border-gray-300 rounded text-right text-xs"
                            title="Other bonus"
                          />
                        </td>
                        <td className="border border-gray-300 px-3 py-2 text-right">
                          <input
                            type="number"
                            min="0"
                            step="1"
                            value={editValues.other_deductions}
                            onChange={(e) => handleEditChange('other_deductions', e.target.value)}
                            className="w-20 px-2 py-1 border border-gray-300 rounded text-right text-xs"
                          />
                        </td>
                        <td className="border border-gray-300 px-3 py-2 text-right text-gray-500">—</td>
                        <td className="border border-gray-300 px-3 py-2 text-right text-gray-500">—</td>
                        <td className="border border-gray-300 px-3 py-2 text-right text-gray-500">—</td>
                        <td className="border border-gray-300 px-3 py-2 text-right text-gray-500">—</td>
                        <td className="border border-gray-300 px-3 py-2 text-right text-gray-500">—</td>
                        <td className="border border-gray-300 px-3 py-2 text-center space-x-1 whitespace-nowrap">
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
                            title="Cancel"
                          >
                            <X size={14} />
                          </button>
                        </td>
                      </>
                    ) : (
                      <>
                        <td className="border border-gray-300 px-3 py-2">{item.employee_name}</td>
                        <td className="border border-gray-300 px-3 py-2 text-right">{item.loss_of_pay_days || 0}</td>
                        <td className="border border-gray-300 px-3 py-2 text-right">{item.overtime_hours || 0}</td>
                        <td className="border border-gray-300 px-3 py-2 text-right">{formatCurrency(combinedBonus)}</td>
                        <td className="border border-gray-300 px-3 py-2 text-right">{formatCurrency(item.other_deductions)}</td>
                        <td className="border border-gray-300 px-3 py-2 text-right">{formatCurrency(item.gross_salary)}</td>
                        <td className="border border-gray-300 px-3 py-2 text-right">{formatCurrency(item.pf)}</td>
                        <td className="border border-gray-300 px-3 py-2 text-right">{formatCurrency(item.esic)}</td>
                        <td className="border border-gray-300 px-3 py-2 text-right">{formatCurrency(item.income_tax)}</td>
                        <td className="border border-gray-300 px-3 py-2 text-right font-medium">{formatCurrency(item.net_salary)}</td>
                        <td className="border border-gray-300 px-3 py-2 text-center">
                          <button
                            type="button"
                            onClick={() => handleEdit(item)}
                            className="text-blue-600 hover:text-blue-700 p-1"
                            title="Edit variable pay"
                          >
                            <Edit2 size={16} />
                          </button>
                        </td>
                      </>
                    )}
                  </tr>
                );
              })
            )}
          </tbody>
          <tfoot className="bg-gray-100 border border-gray-300 font-bold">
            <tr>
              <td className="border border-gray-300 px-3 py-2" colSpan={5}>TOTAL</td>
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
          disabled={isSubmitting || payrollItems.length === 0 || !!editingId}
          className="px-4 py-2 bg-brand-600 text-white rounded-lg font-medium hover:bg-brand-700 disabled:opacity-50"
        >
          {isSubmitting ? 'Creating...' : 'Create Payroll Run'}
        </button>
      </div>
    </form>
  );
}
