/**
 * Payroll calculation utilities for Indian statutory rules (FY 2024-25)
 * Matches backend calculations in server/src/utils.js
 */

function money(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return 0;
  return Math.round((num + Number.EPSILON) * 100) / 100;
}

export function calculatePF(baseSalary, pfPercentage = 12, pfThreshold = 15000) {
  const salary = Math.max(Number(baseSalary) || 0, 0);
  const pct = Math.max(Number(pfPercentage ?? 12), 0);
  const threshold = Number(pfThreshold ?? 15000);
  if (salary === 0 || pct === 0 || salary >= threshold) return 0;
  const pf = (salary * pct) / 100;
  return money(Math.min(pf, 1800));
}

export function calculateESIC(grossSalary, esicPercentage = 0.75, esicThreshold = 21000) {
  const salary = Math.max(Number(grossSalary) || 0, 0);
  const pct = Math.max(Number(esicPercentage ?? 0.75), 0);
  const threshold = Number(esicThreshold ?? 21000);
  if (salary === 0 || pct === 0 || salary >= threshold) return 0;
  return money((salary * pct) / 100);
}

function getSurchargeRate(taxableIncome, regime) {
  if (taxableIncome > 50000000) return regime === 'old' ? 0.37 : 0.25;
  if (taxableIncome > 20000000) return 0.25;
  if (taxableIncome > 10000000) return 0.15;
  if (taxableIncome > 5000000) return 0.1;
  return 0;
}

export function calculateIncomeTax(grossAnnualSalary, regime = 'new') {
  const salary = Math.max(Number(grossAnnualSalary) || 0, 0);

  if (regime === 'old') {
    const taxableIncome = Math.max(0, salary - 50000);
    if (taxableIncome <= 500000) return 0;

    let slabTax;
    if (taxableIncome <= 1000000) {
      slabTax = 12500 + (taxableIncome - 500000) * 0.2;
    } else {
      slabTax = 112500 + (taxableIncome - 1000000) * 0.3;
    }

    const surcharge = slabTax * getSurchargeRate(taxableIncome, 'old');
    return money((slabTax + surcharge) * 1.04);
  }

  // New regime FY 2024-25 (standard deduction: ₹75,000)
  const taxableIncome = Math.max(0, salary - 75000);
  if (taxableIncome <= 700000) return 0;

  let slabTax;
  if (taxableIncome <= 1000000) {
    slabTax = 20000 + (taxableIncome - 700000) * 0.1;
  } else if (taxableIncome <= 1200000) {
    slabTax = 50000 + (taxableIncome - 1000000) * 0.15;
  } else if (taxableIncome <= 1500000) {
    slabTax = 80000 + (taxableIncome - 1200000) * 0.2;
  } else {
    slabTax = 140000 + (taxableIncome - 1500000) * 0.3;
  }

  const taxAfterRelief = Math.min(slabTax, taxableIncome - 700000);
  const surcharge = taxAfterRelief * getSurchargeRate(taxableIncome, 'new');
  return money((taxAfterRelief + surcharge) * 1.04);
}

/**
 * Calculate complete payroll for an employee (matches server calculateIndianPayroll)
 */
export function calculatePayroll(employee, settings, overrides = {}) {
  const baseSalary = Math.max(Number(employee.base_salary ?? 0), 0);
  const overtimeRate = Math.max(Number(employee.overtime_rate ?? 0), 0);
  const workingDays = Number(overrides.workingDays ?? settings.working_days_per_month ?? 26);
  const lossOfPayDays = Math.max(Number(overrides.lossOfPayDays ?? 0), 0);
  const overtimeHours = Math.max(Number(overrides.overtimeHours ?? 0), 0);
  const festivalBonus = Math.max(Number(overrides.festivalBonus ?? 0), 0);
  const otherBonus = Math.max(Number(overrides.otherBonus ?? 0), 0);
  const otherDeductions = Math.max(Number(overrides.otherDeductions ?? 0), 0);

  const effectiveLopDays = workingDays > 0 ? Math.min(lossOfPayDays, workingDays) : 0;
  const perDaySalary = workingDays > 0 ? baseSalary / workingDays : 0;
  const basicSalary = Math.max(baseSalary - perDaySalary * effectiveLopDays, 0);
  const overtimePay = overtimeHours * overtimeRate;
  const grossSalary = basicSalary + overtimePay + festivalBonus + otherBonus;

  const pf = calculatePF(
    basicSalary,
    Number(settings.pf_percentage ?? 12),
    Number(settings.pf_threshold_salary ?? 15000)
  );
  const esicApplicable = settings.esic_applicable ?? true;
  const esic = esicApplicable
    ? calculateESIC(
        grossSalary,
        Number(settings.esic_percentage ?? 0.75),
        Number(settings.esic_threshold_salary ?? 21000)
      )
    : 0;
  const annualTax = calculateIncomeTax(grossSalary * 12, settings.tax_regime ?? 'new');
  const monthlyTax = money(annualTax / 12);

  const totalDeductions = money(pf + esic + monthlyTax + otherDeductions);
  const netSalary = money(Math.max(grossSalary - totalDeductions, 0));

  return {
    employee_id: employee.id,
    employee_name: employee.full_name,
    base_salary: money(baseSalary),
    working_days: workingDays,
    loss_of_pay_days: lossOfPayDays,
    overtime_hours: overtimeHours,
    festival_bonus: money(festivalBonus),
    other_bonus: money(otherBonus),
    other_deductions: money(otherDeductions),
    overtime_pay: money(overtimePay),
    gross_salary: money(grossSalary),
    pf: money(pf),
    esic: money(esic),
    income_tax: monthlyTax,
    total_deductions: totalDeductions,
    net_salary: netSalary,
  };
}

/**
 * Parse a YYYY-MM or YYYY-MM-DD date string without UTC timezone drift.
 */
export function parseLocalMonthDate(dateStr) {
  if (!dateStr) return new Date(NaN);
  const match = String(dateStr).match(/^(\d{4})-(\d{2})/);
  if (!match) return new Date(dateStr);
  return new Date(Number(match[1]), Number(match[2]) - 1, 1);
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
  const parsed = date instanceof Date ? date : parseLocalMonthDate(date);
  return new Intl.DateTimeFormat('en-IN', {
    month: 'long',
    year: 'numeric',
  }).format(parsed);
}
