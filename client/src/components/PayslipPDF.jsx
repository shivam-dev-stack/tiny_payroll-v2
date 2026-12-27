import { useRef } from 'react';
import { Download, Printer, X } from 'lucide-react';
import { formatCurrency } from '../utils/payrollCalculations';
import html2pdf from 'html2pdf.js';

export default function PayslipPDF({ item, payroll, companyName = 'Your Company', onClose }) {
  const contentRef = useRef(null);

  const handleDownload = () => {
    const element = contentRef.current;
    const safeName = String(item.employee_name || 'Employee').replace(/[^a-zA-Z0-9_-]+/g, '_');
    const opt = {
      margin: 10,
      filename: `Payslip_${safeName}_${payroll.month}_${payroll.year}.pdf`,
      image: { type: 'jpeg', quality: 0.98 },
      html2canvas: { scale: 2 },
      jsPDF: { orientation: 'portrait', unit: 'mm', format: 'a4' },
    };
    html2pdf().set(opt).from(element).save();
  };

  const handlePrint = () => {
    const element = contentRef.current;
    if (!element) return;

    const printWindow = window.open('', '_blank', 'height=700,width=850');
    if (!printWindow) {
      window.alert('Please allow pop-ups to print payslips.');
      return;
    }

    const doc = printWindow.document;
    doc.head.replaceChildren();
    doc.body.replaceChildren();

    const title = doc.createElement('title');
    title.textContent = `Payslip - ${item.employee_name || 'Employee'}`;
    doc.head.appendChild(title);

    // Copy loaded stylesheets so Tailwind formatting renders in print preview
    document.querySelectorAll('style, link[rel="stylesheet"]').forEach((node) => {
      doc.head.appendChild(doc.importNode(node, true));
    });

    doc.body.appendChild(doc.importNode(element, true));
    printWindow.focus();
    setTimeout(() => {
      printWindow.print();
    }, 250);
  };

  const monthNames = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December',
  ];

  const monthName = monthNames[payroll.month - 1] || '';
  const daysInMonth = new Date(payroll.year, payroll.month, 0).getDate();

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-lg shadow-xl max-w-3xl w-full max-h-[90vh] overflow-auto">
        {/* Header */}
        <div className="sticky top-0 bg-white border-b border-gray-200 px-6 py-4 flex items-center justify-between">
          <h2 className="text-xl font-semibold text-gray-900">Payslip Preview</h2>
          <div className="flex items-center gap-3">
            <button
              onClick={handleDownload}
              className="flex items-center gap-2 text-blue-600 hover:text-blue-700 font-medium text-sm"
              title="Download as PDF"
            >
              <Download size={18} />
              Download
            </button>
            <button
              onClick={handlePrint}
              className="flex items-center gap-2 text-green-600 hover:text-green-700 font-medium text-sm"
              title="Print payslip"
            >
              <Printer size={18} />
              Print
            </button>
            <button
              onClick={onClose}
              className="text-gray-500 hover:text-gray-700"
            >
              <X size={24} />
            </button>
          </div>
        </div>

        {/* Content */}
        <div ref={contentRef} className="p-8 bg-white">
          {/* Header */}
          <div className="border-b-2 border-gray-800 pb-6 mb-6">
            <h1 className="text-2xl font-bold text-gray-900">{companyName}</h1>
            <p className="text-gray-600 text-sm mt-1">Payroll Statement</p>
          </div>

          {/* Payslip Details */}
          <div className="grid grid-cols-2 gap-6 mb-8">
            <div>
              <p className="text-gray-600 text-xs font-semibold uppercase mb-1">Employee Name</p>
              <p className="text-gray-900 font-medium">{item.employee_name}</p>
            </div>
            <div>
              <p className="text-gray-600 text-xs font-semibold uppercase mb-1">Month & Year</p>
              <p className="text-gray-900 font-medium">
                {monthName} {payroll.year}
              </p>
            </div>
            <div>
              <p className="text-gray-600 text-xs font-semibold uppercase mb-1">Employee ID</p>
              <p className="text-gray-900 font-medium">{item.employee_id.slice(0, 8)}</p>
            </div>
            <div>
              <p className="text-gray-600 text-xs font-semibold uppercase mb-1">Pay Period</p>
              <p className="text-gray-900 font-medium">
                01 - {String(daysInMonth).padStart(2, '0')} {monthName.slice(0, 3)}
              </p>
            </div>
          </div>

          {/* Earnings and Deductions Table */}
          <div className="mb-8">
            <div className="grid grid-cols-2 gap-8">
              {/* Earnings */}
              <div>
                <h3 className="font-bold text-gray-900 text-sm uppercase border-b-2 border-gray-300 pb-2 mb-4">
                  Earnings
                </h3>
                <table className="w-full text-sm">
                  <tbody>
                    <tr className="border-b border-gray-200">
                      <td className="py-2 text-gray-700">Base Salary</td>
                      <td className="py-2 text-right text-gray-900 font-medium">
                        {formatCurrency(item.base_salary)}
                      </td>
                    </tr>
                    {item.bonus > 0 && (
                      <tr className="border-b border-gray-200">
                        <td className="py-2 text-gray-700">Bonus</td>
                        <td className="py-2 text-right text-gray-900 font-medium">
                          {formatCurrency(item.bonus)}
                        </td>
                      </tr>
                    )}
                    <tr className="bg-gray-50 font-bold">
                      <td className="py-2 text-gray-900">Gross Salary</td>
                      <td className="py-2 text-right text-gray-900">
                        {formatCurrency(item.gross_salary)}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Deductions */}
              <div>
                <h3 className="font-bold text-gray-900 text-sm uppercase border-b-2 border-gray-300 pb-2 mb-4">
                  Deductions
                </h3>
                <table className="w-full text-sm">
                  <tbody>
                    <tr className="border-b border-gray-200">
                      <td className="py-2 text-gray-700">Provident Fund (PF)</td>
                      <td className="py-2 text-right text-gray-900 font-medium">
                        {formatCurrency(item.pf)}
                      </td>
                    </tr>
                    <tr className="border-b border-gray-200">
                      <td className="py-2 text-gray-700">ESIC</td>
                      <td className="py-2 text-right text-gray-900 font-medium">
                        {formatCurrency(item.esic)}
                      </td>
                    </tr>
                    <tr className="border-b border-gray-200">
                      <td className="py-2 text-gray-700">Income Tax</td>
                      <td className="py-2 text-right text-gray-900 font-medium">
                        {formatCurrency(item.income_tax)}
                      </td>
                    </tr>
                    {item.deduction > 0 && (
                      <tr className="border-b border-gray-200">
                        <td className="py-2 text-gray-700">Other Deductions</td>
                        <td className="py-2 text-right text-gray-900 font-medium">
                          {formatCurrency(item.deduction)}
                        </td>
                      </tr>
                    )}
                    <tr className="bg-gray-50 font-bold">
                      <td className="py-2 text-gray-900">Total Deductions</td>
                      <td className="py-2 text-right text-gray-900">
                        {formatCurrency(item.total_deductions)}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Net Salary */}
          <div className="bg-gradient-to-r from-green-50 to-green-100 border-2 border-green-300 rounded-lg p-6 mb-8">
            <div className="grid grid-cols-2 gap-8">
              <div>
                <p className="text-green-700 text-xs font-semibold uppercase mb-2">Amount Payable</p>
                <p className="text-green-900 text-3xl font-bold">{formatCurrency(item.net_salary)}</p>
              </div>
              <div>
                <p className="text-green-700 text-xs font-semibold uppercase mb-2">In Words</p>
                <p className="text-green-900 font-medium">
                  {numberToWords(Math.floor(item.net_salary))} Rupees Only
                </p>
              </div>
            </div>
          </div>

          {/* Summary */}
          <div className="bg-gray-50 border border-gray-300 rounded-lg p-6 mb-8">
            <h3 className="font-bold text-gray-900 mb-4">Summary</h3>
            <table className="w-full text-sm">
              <tbody>
                <tr className="border-b border-gray-200">
                  <td className="py-2 text-gray-700">Total Earnings</td>
                  <td className="py-2 text-right text-gray-900 font-medium">
                    {formatCurrency(item.gross_salary)}
                  </td>
                </tr>
                <tr className="border-b border-gray-200">
                  <td className="py-2 text-gray-700">Total Deductions</td>
                  <td className="py-2 text-right text-gray-900 font-medium">
                    {formatCurrency(item.total_deductions)}
                  </td>
                </tr>
                <tr className="bg-white font-bold">
                  <td className="py-3 text-gray-900">Net Pay</td>
                  <td className="py-3 text-right text-gray-900 text-lg">
                    {formatCurrency(item.net_salary)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Footer */}
          <div className="border-t-2 border-gray-300 pt-6 mt-8 text-center text-xs text-gray-600">
            <p>This is a computer-generated payslip and does not require a signature.</p>
            <p className="mt-2">
              Generated on {new Date().toLocaleDateString('en-IN')}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Convert number to words (Indian numbering system: crore, lakh, thousand)
 */
function numberToWords(num) {
  const value = Math.trunc(Number(num) || 0);
  if (value === 0) return 'Zero';
  if (value < 0) return `Minus ${numberToWords(Math.abs(value))}`;

  const ones = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'];
  const tens = [
    '',
    'Ten',
    'Twenty',
    'Thirty',
    'Forty',
    'Fifty',
    'Sixty',
    'Seventy',
    'Eighty',
    'Ninety',
  ];
  const teens = [
    'Ten',
    'Eleven',
    'Twelve',
    'Thirteen',
    'Fourteen',
    'Fifteen',
    'Sixteen',
    'Seventeen',
    'Eighteen',
    'Nineteen',
  ];

  function convertBelow1000(n) {
    if (n === 0) return '';
    if (n < 10) return ones[n];
    if (n < 20) return teens[n - 10];
    if (n < 100) return tens[Math.floor(n / 10)] + (n % 10 !== 0 ? ' ' + ones[n % 10] : '');
    return ones[Math.floor(n / 100)] + ' Hundred' + (n % 100 !== 0 ? ' ' + convertBelow1000(n % 100) : '');
  }

  const parts = [];
  let remaining = value;

  if (remaining >= 10000000) {
    const crores = Math.floor(remaining / 10000000);
    parts.push(`${crores >= 1000 ? numberToWords(crores) : convertBelow1000(crores)} Crore`);
    remaining %= 10000000;
  }
  if (remaining >= 100000) {
    parts.push(`${convertBelow1000(Math.floor(remaining / 100000))} Lakh`);
    remaining %= 100000;
  }
  if (remaining >= 1000) {
    parts.push(`${convertBelow1000(Math.floor(remaining / 1000))} Thousand`);
    remaining %= 1000;
  }
  if (remaining > 0) {
    parts.push(convertBelow1000(remaining));
  }

  return parts.join(' ');
}
