/**
 * Utility functions for Indian payroll calculations (FY 2024-25)
 */

export function money(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return 0;
  return Math.round((num + Number.EPSILON) * 100) / 100;
}

/**
 * Calculate Provident Fund (PF) deduction
 * Default: 12% of basic salary, capped at ₹1,800/month if salary < threshold.
 * No PF if salary <= 0 or salary >= threshold.
 */
export function calculatePF(baseSalary, pfPercentage = 12, pfThreshold = 15000) {
  const salary = Math.max(Number(baseSalary) || 0, 0);
  const pct = Math.max(Number(pfPercentage ?? 12), 0);
  const threshold = Number(pfThreshold ?? 15000);

  if (salary === 0 || pct === 0 || salary >= threshold) {
    return 0;
  }

  const pf = (salary * pct) / 100;
  // Cap at ₹1,800 per month (EPFO statutory ceiling)
  return money(Math.min(pf, 1800));
}

/**
 * Calculate ESIC deduction
 * Default: 0.75% of gross salary, applicable only if salary < ₹21,000.
 * Employee contribution is 0.75%; employer contributes 3.25% (not a deduction).
 */
export function calculateESIC(
  grossSalary,
  esicPercentage = 0.75,
  esicThreshold = 21000
) {
  const salary = Math.max(Number(grossSalary) || 0, 0);
  const pct = Math.max(Number(esicPercentage ?? 0.75), 0);
  const threshold = Number(esicThreshold ?? 21000);

  if (salary === 0 || pct === 0 || salary >= threshold) {
    return 0;
  }

  return money((salary * pct) / 100);
}

function getSurchargeRate(taxableIncome, regime) {
  if (taxableIncome > 50000000) return regime === "old" ? 0.37 : 0.25;
  if (taxableIncome > 20000000) return 0.25;
  if (taxableIncome > 10000000) return 0.15;
  if (taxableIncome > 5000000) return 0.1;
  return 0;
}

/**
 * Calculate annual Income Tax for FY 2024-25 including Section 87A rebate,
 * surcharge, and 4% Health & Education Cess.
 */
export function calculateIncomeTax(grossAnnualSalary, regime = "new") {
  const salary = Math.max(Number(grossAnnualSalary) || 0, 0);

  if (regime === "new") {
    // New Tax Regime FY 2024-25 (standard deduction: ₹75,000)
    const taxableIncome = Math.max(salary - 75000, 0);

    // Section 87A rebate: zero tax for taxable income up to ₹7,00,000
    if (taxableIncome <= 700000) return 0;

    let slabTax = 0;
    if (taxableIncome <= 1000000) {
      slabTax = 20000 + (taxableIncome - 700000) * 0.1;
    } else if (taxableIncome <= 1200000) {
      slabTax = 50000 + (taxableIncome - 1000000) * 0.15;
    } else if (taxableIncome <= 1500000) {
      slabTax = 80000 + (taxableIncome - 1200000) * 0.2;
    } else {
      slabTax = 140000 + (taxableIncome - 1500000) * 0.3;
    }

    // Marginal relief just above ₹7,00,000
    const taxAfterRelief = Math.min(slabTax, taxableIncome - 700000);
    const surcharge = taxAfterRelief * getSurchargeRate(taxableIncome, "new");
    const totalWithCess = (taxAfterRelief + surcharge) * 1.04;
    return money(totalWithCess);
  }

  if (regime === "old") {
    // Old Tax Regime FY 2024-25 (standard deduction: ₹50,000)
    const taxableIncome = Math.max(salary - 50000, 0);

    // Section 87A rebate: zero tax for taxable income up to ₹5,00,000
    if (taxableIncome <= 500000) return 0;

    let slabTax = 0;
    if (taxableIncome <= 1000000) {
      slabTax = 12500 + (taxableIncome - 500000) * 0.2;
    } else {
      slabTax = 112500 + (taxableIncome - 1000000) * 0.3;
    }

    const surcharge = slabTax * getSurchargeRate(taxableIncome, "old");
    const totalWithCess = (slabTax + surcharge) * 1.04;
    return money(totalWithCess);
  }

  return 0;
}

/**
 * Calculate Loss of Pay (LOP) based on unpaid absence days
 */
export function calculateLOP(lossOfPayDays, dailyRate) {
  return money(Math.max(Number(lossOfPayDays) || 0, 0) * Math.max(Number(dailyRate) || 0, 0));
}

/**
 * Enhanced salary calculation with Indian statutory deductions
 * Handles: Basic, HRA, DA, OT, Bonuses, LOP, PF, ESIC, Income Tax, net
 */
export function calculateIndianPayroll(input) {
  // Parse inputs (safe against explicit 0 values)
  const baseSalary = Math.max(Number(input.baseSalary ?? 0), 0);
  const overtimeRate = Math.max(Number(input.overtimeRate ?? 0), 0);
  const workingDays = Number(input.workingDays ?? 26);
  const lossOfPayDays = Math.max(Number(input.lossOfPayDays ?? 0), 0);
  const overtimeHours = Math.max(Number(input.overtimeHours ?? 0), 0);
  const festivalBonus = Math.max(Number(input.festivalBonus ?? 0), 0);
  const otherBonus = Math.max(Number(input.otherBonus ?? 0), 0);
  const otherDeductions = Math.max(Number(input.otherDeductions ?? 0), 0);

  // Settings
  const pfPercentage = Number(input.pfPercentage ?? 12);
  const pfThreshold = Number(input.pfThreshold ?? 15000);
  const esicPercentage = Number(input.esicPercentage ?? 0.75);
  const esicThreshold = Number(input.esicThreshold ?? 21000);
  const esicApplicable = input.esicApplicable ?? true;
  const taxRegime = input.taxRegime ?? "new";

  // Calculate basic salary after LOP adjustment (clamped to >= 0)
  const effectiveLopDays =
    workingDays > 0 ? Math.min(lossOfPayDays, workingDays) : 0;
  const perDaySalary = workingDays > 0 ? baseSalary / workingDays : 0;
  const lopDeduction = perDaySalary * effectiveLopDays;

  const basicSalary = Math.max(baseSalary - lopDeduction, 0);
  const dearness = Math.max(Number(input.dearnessAllowance ?? 0), 0);
  const hra = Math.max(Number(input.houseRentAllowance ?? 0), 0);

  // overtimeRate is a flat ₹/hour rate
  const overtimePay = overtimeHours * overtimeRate;

  const grossSalary =
    basicSalary + dearness + hra + overtimePay + festivalBonus + otherBonus;

  // Calculate statutory deductions
  const pfDeduction = calculatePF(basicSalary, pfPercentage, pfThreshold);
  const esicDeduction = esicApplicable
    ? calculateESIC(grossSalary, esicPercentage, esicThreshold)
    : 0;

  // Income tax: monthly TDS = 1/12 of projected annual tax
  const annualGross = grossSalary * 12;
  const annualTax = calculateIncomeTax(annualGross, taxRegime);
  const incomeTax = money(annualTax / 12);

  // Total deductions
  const totalDeduction = money(
    pfDeduction + esicDeduction + incomeTax + otherDeductions
  );

  // Net salary (clamped at >= 0)
  const netSalary = money(Math.max(grossSalary - totalDeduction, 0));

  return {
    basicSalary: money(basicSalary),
    dearnessAllowance: money(dearness),
    houseRentAllowance: money(hra),
    overtimePay: money(overtimePay),
    grossSalary: money(grossSalary),
    pfDeduction: money(pfDeduction),
    esicDeduction: money(esicDeduction),
    incomeTax: money(incomeTax),
    otherDeductions: money(otherDeductions),
    totalDeduction: money(totalDeduction),
    netSalary: money(netSalary),
  };
}

/**
 * Legacy salary calculation (backward compatibility)
 */
export function calculateSalary(input) {
  const baseSalary = Math.max(Number(input.baseSalary ?? 0), 0);
  const overtimeRate = Math.max(Number(input.overtimeRate ?? 0), 0);
  const workingDays = Number(input.workingDays ?? 26);
  const unpaidAbsenceDays = Math.max(Number(input.unpaidAbsenceDays ?? 0), 0);
  const overtimeHours = Math.max(Number(input.overtimeHours ?? 0), 0);
  const festivalBonus = Math.max(Number(input.festivalBonus ?? 0), 0);
  const otherBonus = Math.max(Number(input.otherBonus ?? 0), 0);
  const otherDeductions = Math.max(Number(input.otherDeductions ?? 0), 0);

  const effectiveUnpaidDays =
    workingDays > 0 ? Math.min(unpaidAbsenceDays, workingDays) : 0;
  const perDaySalary = workingDays > 0 ? baseSalary / workingDays : 0;
  const absenceDeduction = perDaySalary * effectiveUnpaidDays;
  const overtimePay = overtimeHours * overtimeRate;
  const grossSalary = baseSalary + overtimePay + festivalBonus + otherBonus;
  const deductionAmount = absenceDeduction + otherDeductions;
  const netSalary = Math.max(grossSalary - deductionAmount, 0);

  return {
    grossSalary: money(grossSalary),
    deductionAmount: money(deductionAmount),
    netSalary: money(netSalary),
  };
}
