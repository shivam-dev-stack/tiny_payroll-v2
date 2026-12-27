import { useParams, useNavigate } from 'react-router-dom';
import { ArrowLeft, Download, Lock } from 'lucide-react';
import { useState, useEffect } from 'react';
import apiClient from '../api/apiClient';
import toast from 'react-hot-toast';
import { formatCurrency, formatMonthYear } from '../utils/payrollCalculations';
import { useAuth } from '../hooks/useAuth';
import PayslipPDF from '../components/PayslipPDF';
import html2pdf from 'html2pdf.js';

export default function PayrollDetailPage() {
  const navigate = useNavigate();
  const { workspaceId, payrollId } = useParams();
  const { currentWorkspace } = useAuth();
  const companyName = currentWorkspace?.name || 'Company';
  const [loadedPayroll, setLoadedPayroll] = useState({ key: null, data: null });
  const requestKey = `${workspaceId}:${payrollId}`;
  const payroll = loadedPayroll.data;
  const isLoading = loadedPayroll.key !== requestKey;
  const [isLocking, setIsLocking] = useState(false);
  const [selectedPayslip, setSelectedPayslip] = useState(null);

  useEffect(() => {
    let active = true;
    const loadPayroll = async () => {
      try {
        const response = await apiClient.get(`/api/payroll/runs/${payrollId}`);
        const { payrollRun, items } = response.data;
        if (!payrollRun || !Array.isArray(items)) {
          throw new Error('Unexpected payroll response from API');
        }
        const [year, month] = payrollRun.payroll_month.slice(0, 10).split('-').map(Number);
        const normalizedPayroll = {
          ...payrollRun,
          year,
          month,
          items: items.map((item) => ({
            ...item,
            employee_name: item.full_name,
            pf: item.pf_deduction,
            esic: item.esic_deduction,
            total_deductions: item.total_deduction,
            bonus: Number(item.festival_bonus || 0) + Number(item.other_bonus || 0),
            deduction: Number(item.other_deductions || 0),
          })),
        };
        if (active) setLoadedPayroll({ key: requestKey, data: normalizedPayroll });
      } catch (error) {
        if (active) {
          console.error('Failed to load payroll:', error);
          toast.error('Failed to load payroll');
          navigate(`/workspace/${workspaceId}/payroll`);
        }
      }
    };

    loadPayroll();
    return () => {
      active = false;
    };
  }, [payrollId, workspaceId, requestKey, navigate]);

  const handleFinalize = async () => {
    if (!window.confirm('Are you sure you want to finalize this payroll? This cannot be undone.')) {
      return;
    }

    setIsLocking(true);
    try {
      await apiClient.post(`/api/payroll/runs/${payrollId}/finalize`);
      toast.success('Payroll finalized successfully');
      const response = await apiClient.get(`/api/payroll/runs/${payrollId}`);
      const { payrollRun, items } = response.data;
      const [year, month] = payrollRun.payroll_month.slice(0, 10).split('-').map(Number);
      setLoadedPayroll({
        key: requestKey,
        data: {
          ...payrollRun,
          year,
          month,
          items: items.map((item) => ({
            ...item,
            employee_name: item.full_name,
            pf: item.pf_deduction,
            esic: item.esic_deduction,
            total_deductions: item.total_deduction,
            bonus: Number(item.festival_bonus || 0) + Number(item.other_bonus || 0),
            deduction: Number(item.other_deductions || 0),
          })),
        },
      });
    } catch (error) {
      console.error('Failed to finalize payroll:', error);
      toast.error(error.response?.data?.message || 'Failed to finalize payroll');
    } finally {
      setIsLocking(false);
    }
  };

  const handleExportPayslips = async () => {
    if (!payroll.items?.length) {
      toast.error('There are no payslips to export');
      return;
    }

    const container = document.createElement('div');
    container.style.cssText = 'width: 760px; padding: 24px; color: #111827; background: #fff; font-family: Arial, sans-serif;';

    const addText = (parent, tag, text, styles = '') => {
      const element = document.createElement(tag);
      element.textContent = text;
      if (styles) element.style.cssText = styles;
      parent.appendChild(element);
      return element;
    };

    for (const [index, item] of payroll.items.entries()) {
      const page = document.createElement('section');
      page.style.cssText = `padding: 20px; ${index < payroll.items.length - 1 ? 'break-after: page; page-break-after: always;' : ''}`;
      addText(page, 'h1', companyName, 'font-size: 24px; margin: 0 0 8px;');
      addText(page, 'p', `Payslip - ${formatMonthYear(monthDate)}`, 'font-size: 16px; margin: 0 0 24px;');
      addText(page, 'h2', item.employee_name || 'Employee', 'font-size: 20px; margin: 0 0 8px;');
      addText(page, 'p', `Employee ID: ${item.employee_id}`, 'color: #4b5563; margin: 0 0 20px;');

      const table = document.createElement('table');
      table.style.cssText = 'width: 100%; border-collapse: collapse; font-size: 14px;';
      const rows = [
        ['Base Salary', item.base_salary],
        ['Gross Salary', item.gross_salary],
        ['Provident Fund (PF)', item.pf],
        ['ESIC', item.esic],
        ['Income Tax', item.income_tax],
        ['Total Deductions', item.total_deductions],
        ['Net Pay', item.net_salary],
      ];

      for (const [label, amount] of rows) {
        const row = table.insertRow();
        row.style.borderBottom = '1px solid #d1d5db';
        const labelCell = row.insertCell();
        labelCell.textContent = label;
        labelCell.style.padding = '12px 8px';
        const amountCell = row.insertCell();
        amountCell.textContent = formatCurrency(amount);
        amountCell.style.cssText = 'padding: 12px 8px; text-align: right;';
      }

      page.appendChild(table);
      addText(
        page,
        'p',
        'This is a computer-generated payslip and does not require a signature.',
        'margin-top: 32px; color: #4b5563; font-size: 12px;'
      );
      container.appendChild(page);
    }

    container.style.position = 'fixed';
    container.style.left = '-10000px';
    document.body.appendChild(container);

    try {
      await html2pdf()
        .set({
          margin: 10,
          filename: `Payslips_${payroll.payroll_month.slice(0, 7)}.pdf`,
          image: { type: 'jpeg', quality: 0.98 },
          html2canvas: { scale: 2 },
          jsPDF: { orientation: 'portrait', unit: 'mm', format: 'a4' },
          pagebreak: { mode: ['css', 'legacy'] },
        })
        .from(container)
        .save();
    } catch (error) {
      console.error('Failed to export payslips:', error);
      toast.error('Failed to export payslips');
    } finally {
      container.remove();
    }
  };

  if (isLoading) {
    return (
      <div className="p-8 text-center">
        <p className="text-gray-600">Loading payroll...</p>
      </div>
    );
  }

  if (!payroll) {
    return (
      <div className="p-8 text-center">
        <p className="text-gray-600">Payroll not found</p>
      </div>
    );
  }

  const monthDate = new Date(payroll.year, payroll.month - 1, 1);
  const totalGross = payroll.items?.reduce((sum, item) => sum + Number(item.gross_salary), 0) || 0;
  const totalPF = payroll.items?.reduce((sum, item) => sum + Number(item.pf), 0) || 0;
  const totalESIC = payroll.items?.reduce((sum, item) => sum + Number(item.esic), 0) || 0;
  const totalTax = payroll.items?.reduce((sum, item) => sum + Number(item.income_tax), 0) || 0;
  const totalDeductions = payroll.items?.reduce((sum, item) => sum + Number(item.total_deductions), 0) || 0;
  const totalNet = payroll.items?.reduce((sum, item) => sum + Number(item.net_salary), 0) || 0;

  const isDraft = payroll.status === 'draft' && !payroll.locked;
  const isFinalized = payroll.status === 'finalized' && !payroll.locked;
  const isLocked = Boolean(payroll.locked);

  return (
    <div>
      <button
        onClick={() => navigate(-1)}
        className="flex items-center gap-2 text-brand-600 hover:text-brand-700 mb-6 font-medium"
      >
        <ArrowLeft size={20} />
        Back
      </button>

      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">{formatMonthYear(monthDate)}</h1>
          <p className="text-gray-600 mt-1">Payroll Run Details</p>
        </div>
        <div className="flex items-center gap-3">
          <span className={`px-4 py-2 rounded-full font-medium text-sm ${
            isDraft ? 'bg-yellow-100 text-yellow-800' :
            isFinalized ? 'bg-green-100 text-green-800' :
            'bg-gray-100 text-gray-800'
          }`}>
            {isDraft && 'Draft'}
            {isFinalized && 'Finalized'}
            {isLocked && (
              <span className="flex items-center gap-1">
                <Lock size={14} /> Locked
              </span>
            )}
          </span>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
        <div className="bg-white rounded-lg shadow p-4">
          <p className="text-gray-600 text-sm">Total Gross</p>
          <p className="font-bold text-xl mt-1">{formatCurrency(totalGross)}</p>
        </div>
        <div className="bg-white rounded-lg shadow p-4">
          <p className="text-gray-600 text-sm">Total Deductions</p>
          <p className="font-bold text-xl mt-1 text-red-600">{formatCurrency(totalDeductions)}</p>
        </div>
        <div className="bg-white rounded-lg shadow p-4">
          <p className="text-gray-600 text-sm">Total Net</p>
          <p className="font-bold text-xl mt-1 text-green-600">{formatCurrency(totalNet)}</p>
        </div>
        <div className="bg-white rounded-lg shadow p-4">
          <p className="text-gray-600 text-sm">Employees</p>
          <p className="font-bold text-xl mt-1">{payroll.items?.length || 0}</p>
        </div>
      </div>

      {/* Details Card */}
      <div className="bg-white rounded-lg shadow p-6 mb-8">
        <h2 className="text-xl font-semibold text-gray-900 mb-4">Breakdown</h2>
        <div className="grid grid-cols-2 md:grid-cols-6 gap-4 p-4 bg-gray-50 rounded">
          <div>
            <p className="text-gray-600 text-xs">Gross</p>
            <p className="font-bold">{formatCurrency(totalGross)}</p>
          </div>
          <div>
            <p className="text-gray-600 text-xs">PF</p>
            <p className="font-bold">{formatCurrency(totalPF)}</p>
          </div>
          <div>
            <p className="text-gray-600 text-xs">ESIC</p>
            <p className="font-bold">{formatCurrency(totalESIC)}</p>
          </div>
          <div>
            <p className="text-gray-600 text-xs">Tax</p>
            <p className="font-bold">{formatCurrency(totalTax)}</p>
          </div>
          <div>
            <p className="text-gray-600 text-xs">Total Deductions</p>
            <p className="font-bold text-red-600">{formatCurrency(totalDeductions)}</p>
          </div>
          <div>
            <p className="text-gray-600 text-xs">Net</p>
            <p className="font-bold text-green-600">{formatCurrency(totalNet)}</p>
          </div>
        </div>
      </div>

      {/* Payroll Items Table */}
      <div className="bg-white rounded-lg shadow overflow-hidden mb-8">
        <div className="px-6 py-4 border-b border-gray-200">
          <h2 className="text-lg font-semibold text-gray-900">Payroll Items</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                <th className="px-6 py-3 text-left font-semibold text-gray-900">Employee</th>
                <th className="px-6 py-3 text-right font-semibold text-gray-900">Base</th>
                <th className="px-6 py-3 text-right font-semibold text-gray-900">Gross</th>
                <th className="px-6 py-3 text-right font-semibold text-gray-900">PF</th>
                <th className="px-6 py-3 text-right font-semibold text-gray-900">ESIC</th>
                <th className="px-6 py-3 text-right font-semibold text-gray-900">Tax</th>
                <th className="px-6 py-3 text-right font-semibold text-gray-900">Net</th>
                <th className="px-6 py-3 text-center font-semibold text-gray-900">Actions</th>
              </tr>
            </thead>
            <tbody>
              {payroll.items?.map((item) => (
                <tr key={item.id} className="border-b border-gray-200 hover:bg-gray-50">
                  <td className="px-6 py-3 font-medium text-gray-900">{item.employee_name}</td>
                  <td className="px-6 py-3 text-right">{formatCurrency(item.base_salary)}</td>
                  <td className="px-6 py-3 text-right">{formatCurrency(item.gross_salary)}</td>
                  <td className="px-6 py-3 text-right">{formatCurrency(item.pf)}</td>
                  <td className="px-6 py-3 text-right">{formatCurrency(item.esic)}</td>
                  <td className="px-6 py-3 text-right">{formatCurrency(item.income_tax)}</td>
                  <td className="px-6 py-3 text-right font-medium text-green-600">{formatCurrency(item.net_salary)}</td>
                  <td className="px-6 py-3 text-center">
                    <button
                      onClick={() => setSelectedPayslip(item)}
                      className="text-blue-600 hover:text-blue-700 text-xs font-medium"
                      title="View payslip"
                    >
                      View
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot className="bg-gray-100 font-bold border-t-2 border-gray-300">
              <tr>
                <td className="px-6 py-3">TOTAL</td>
                <td className="px-6 py-3 text-right">-</td>
                <td className="px-6 py-3 text-right">{formatCurrency(totalGross)}</td>
                <td className="px-6 py-3 text-right">{formatCurrency(totalPF)}</td>
                <td className="px-6 py-3 text-right">{formatCurrency(totalESIC)}</td>
                <td className="px-6 py-3 text-right">{formatCurrency(totalTax)}</td>
                <td className="px-6 py-3 text-right">{formatCurrency(totalNet)}</td>
                <td className="px-6 py-3"></td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      {/* Actions */}
      <div className="flex gap-3 justify-end mb-8">
        {isDraft && (
          <button
            onClick={handleFinalize}
            disabled={isLocking}
            className="flex items-center gap-2 bg-green-600 text-white px-4 py-2 rounded-lg hover:bg-green-700 disabled:opacity-50 font-medium"
          >
            <Lock size={20} />
            {isLocking ? 'Finalizing...' : 'Finalize Payroll'}
          </button>
        )}
        {(isFinalized || isLocked) && (
          <button
            onClick={handleExportPayslips}
            className="flex items-center gap-2 bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 font-medium"
          >
            <Download size={20} />
            Export Payslips
          </button>
        )}
      </div>

      {/* Payslip Modal */}
      {selectedPayslip && (
        <PayslipPDF
          item={selectedPayslip}
          payroll={payroll}
          companyName={companyName}
          onClose={() => setSelectedPayslip(null)}
        />
      )}
    </div>
  );
}
