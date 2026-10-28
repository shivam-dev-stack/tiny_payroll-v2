/**
 * Payroll calculation utilities for Indian statutory rules
 * Matches backend calculations in server/src/utils.js
 */

export function calculatePF(baseSalary, pfPercentage = 12, pfThreshold = 21000) {
  if (baseSalary >= pfThreshold) return 0;
  const pf = baseSalary * (pfPercentage / 100);
  return Math.min(pf, 1800); // Cap at ₹1,800/month
}

export function calculateESIC(grossSalary, esicPercentage = 0.75, esicThreshold = 21000) {
  if (grossSalary >= esicThreshold) return 0;
  return grossSalary * (esicPercentage / 100);
}

export function calculateIncomeTax(grossAnnualSalary, regime = 'new') {
  if (regime === 'old') {
    const stdDeduction = 50000;
    const taxableIncome = Math.max(0, grossAnnualSalary - stdDeduction);

    if (taxableIncome === 0) return 0;
    if (taxableIncome <= 250000) return 0;
    if (taxableIncome <= 500000) return (taxableIncome - 250000) * 0.05;
    if (taxableIncome <= 1000000) return 12500 + (taxableIncome - 500000) * 0.2;
    return 112500 + (taxableIncome - 1000000) * 0.3;
  }

  // New regime (default)
  const stdDeduction = 75000;
  const taxableIncome = Math.max(0, grossAnnualSalary - stdDeduction);

  if (taxableIncome === 0) return 0;
  if (taxableIncome <= 300000) return taxableIncome * 0.05;
  if (taxableIncome <= 700000) return 15000 + (taxableIncome - 300000) * 0.1;
  if (taxableIncome <= 1000000) return 55000 + (taxableIncome - 700000) * 0.15;
  if (taxableIncome <= 1200000) return 100000 + (taxableIncome - 1000000) * 0.2;
  if (taxableIncome <= 1500000) return 140000 + (taxableIncome - 1200000) * 0.25;
  return 215000 + (taxableIncome - 1500000) * 0.3;
}

/**
 * Calculate complete payroll for an employee
 */
export function calculatePayroll(employee, settings) {
  const baseSalary = Number(employee.base_salary);
  const grossSalary = baseSalary; // Assuming no other earnings for MVP

  // Annual salary for tax calculation
  const grossAnnualSalary = grossSalary * 12;

  // Calculate deductions
  const pf = calculatePF(
    baseSalary,
    Number(settings.pf_percentage),
    Number(settings.pf_threshold_salary)
  );
  const esic = calculateESIC(
    grossSalary,
    Number(settings.esic_percentage),
    Number(settings.esic_threshold_salary)
  );
  const annualTax = calculateIncomeTax(grossAnnualSalary, settings.tax_regime);
  const monthlyTax = Math.round((annualTax / 12) * 100) / 100; // Pro-rate and round

  const totalDeductions = pf + esic + monthlyTax;
  const netSalary = grossSalary - totalDeductions;

  return {
    employee_id: employee.id,
    employee_name: employee.full_name,
    base_salary: baseSalary,
    gross_salary: grossSalary,
    pf: Math.round(pf * 100) / 100,
    esic: Math.round(esic * 100) / 100,
    income_tax: Math.round(monthlyTax * 100) / 100,
    total_deductions: Math.round(totalDeductions * 100) / 100,
    net_salary: Math.round(netSalary * 100) / 100,
  };
}

/**
 * Format currency for display
 */
export function formatCurrency(amount) {
  return '₹' + Number(amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/**
 * Format month/year for display
 */
export function formatMonthYear(date) {
  return new Intl.DateTimeFormat('en-IN', {
    month: 'long',
    year: 'numeric',
  }).format(date);
}
