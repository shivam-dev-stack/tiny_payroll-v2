/**
 * Utility functions for Indian payroll calculations
 */

export function money(value) {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

/**
 * Calculate Provident Fund (PF) deduction
 * 12% of basic salary, capped at ₹1,800/month if salary < ₹21,000
 * No PF if salary >= ₹21,000 (as per EPFO rules)
 */
export function calculatePF(baseSalary, pfPercentage = 12, pfThreshold = 21000) {
  const salary = Number(baseSalary);
  
  // No PF if salary >= threshold
  if (salary >= pfThreshold) {
    return 0;
  }

  const pf = (salary * pfPercentage) / 100;
  // Cap at ₹1,800 per month (as per EPFO ceiling)
  return money(Math.min(pf, 1800));
}

/**
 * Calculate ESIC deduction
 * 0.75% of gross salary, applicable only if salary < ₹21,000
 * Employee contribution is 0.75%, employer contributes 3.25% (not a deduction)
 */
export function calculateESIC(grossSalary, esicPercentage = 0.75, esicThreshold = 21000) {
  const salary = Number(grossSalary);
  
  // No ESIC if salary >= threshold
  if (salary >= esicThreshold) {
    return 0;
  }

  return money((salary * esicPercentage) / 100);
}

/**
 * Calculate Income Tax (New Regime - 2024-25)
 * Returns tax for full financial year amount
 * Frontend will pro-rate for months worked
 */
export function calculateIncomeTax(grossAnnualSalary, regime = "new") {
  const salary = Number(grossAnnualSalary);

  if (regime === "new") {
    // New Tax Regime FY 2024-25 slabs (standard deduction: ₹75,000)
    const taxableIncome = Math.max(salary - 75000, 0);

    if (taxableIncome === 0) return 0;
    if (taxableIncome <= 300000) return money(taxableIncome * 0.05);
    if (taxableIncome <= 700000)
      return money(15000 + (taxableIncome - 300000) * 0.1);
    if (taxableIncome <= 1000000)
      return money(55000 + (taxableIncome - 700000) * 0.15);
    if (taxableIncome <= 1200000)
      return money(100000 + (taxableIncome - 1000000) * 0.2);
    if (taxableIncome <= 1500000)
      return money(140000 + (taxableIncome - 1200000) * 0.25);
    
    return money(215000 + (taxableIncome - 1500000) * 0.3);
  }

  if (regime === "old") {
    // Old Tax Regime FY 2024-25 slabs (standard deduction: ₹50,000)
    const taxableIncome = Math.max(salary - 50000, 0);

    if (taxableIncome === 0) return 0;
    if (taxableIncome <= 250000) return 0;
    if (taxableIncome <= 500000)
      return money((taxableIncome - 250000) * 0.05);
    if (taxableIncome <= 1000000)
      return money(12500 + (taxableIncome - 500000) * 0.2);
    
    return money(112500 + (taxableIncome - 1000000) * 0.3);
  }

  return 0;
}

/**
 * Calculate Loss of Pay (LOP) based on unpaid absence days
 */
export function calculateLOP(lossOfPayDays, dailyRate) {
  return money(Number(lossOfPayDays) * Number(dailyRate));
}

/**
 * Enhanced salary calculation with Indian statutory deductions
 * Handles: Basic, HRA, DA, gross, PF, ESIC, Income Tax, net
 */
export function calculateIndianPayroll(input) {
  // Parse inputs
  const baseSalary = Number(input.baseSalary || 0);
  const overtimeRate = Number(input.overtimeRate || 0);
  const workingDays = Number(input.workingDays || 26);
  const paidLeaveDays = Number(input.paidLeaveDays || 0);
  const lossOfPayDays = Number(input.lossOfPayDays || 0);
  const overtimeHours = Number(input.overtimeHours || 0);
  const festivalBonus = Number(input.festivalBonus || 0);
  const otherBonus = Number(input.otherBonus || 0);
  const otherDeductions = Number(input.otherDeductions || 0);

  // Settings
  const pfPercentage = Number(input.pfPercentage || 12);
  const pfThreshold = Number(input.pfThreshold || 21000);
  const esicPercentage = Number(input.esicPercentage || 0.75);
  const esicThreshold = Number(input.esicThreshold || 21000);
  const taxRegime = input.taxRegime || "new";

  // Calculate basic salary after leave adjustments
  const perDaySalary = workingDays > 0 ? baseSalary / workingDays : 0;
  const lopDeduction = perDaySalary * lossOfPayDays;

  // Assuming DA is typically 0 for small businesses, HRA varies by location
  const basicSalary = baseSalary - lopDeduction;
  const dearness = Number(input.dearnessAllowance || 0);
  const hra = Number(input.houseRentAllowance || 0);

  // Gross salary = Basic + DA + HRA + OT + Bonuses
  const overtimePay = baseSalary > 0 && workingDays > 0 
    ? (baseSalary / workingDays / 8) * overtimeHours * overtimeRate 
    : 0;
  
  const grossSalary =
    basicSalary + dearness + hra + overtimePay + festivalBonus + otherBonus;

  // Calculate deductions
  const pfDeduction = calculatePF(basicSalary, pfPercentage, pfThreshold);
  const esicDeduction = calculateESIC(grossSalary, esicPercentage, esicThreshold);

  // Income tax: For monthly payroll, use 1/12 of annual calculation
  const annualGross = grossSalary * 12;
  const annualTax = calculateIncomeTax(annualGross, taxRegime);
  const incomeTax = money(annualTax / 12);

  // Total deductions
  const totalDeduction = money(
    pfDeduction + esicDeduction + incomeTax + otherDeductions
  );

  // Net salary
  const netSalary = money(grossSalary - totalDeduction);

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
  const baseSalary = Number(input.baseSalary);
  const overtimeRate = Number(input.overtimeRate);
  const workingDays = Number(input.workingDays || 26);
  const unpaidAbsenceDays = Number(input.unpaidAbsenceDays || 0);
  const overtimeHours = Number(input.overtimeHours || 0);
  const festivalBonus = Number(input.festivalBonus || 0);
  const otherBonus = Number(input.otherBonus || 0);
  const otherDeductions = Number(input.otherDeductions || 0);

  const perDaySalary = workingDays > 0 ? baseSalary / workingDays : 0;
  const absenceDeduction = perDaySalary * unpaidAbsenceDays;
  const overtimePay =
    baseSalary * overtimeHours * (overtimeRate / 26);
  const grossSalary = baseSalary + overtimePay + festivalBonus + otherBonus;
  const deductionAmount = absenceDeduction + otherDeductions;
  const netSalary = grossSalary - deductionAmount;

  return {
    grossSalary: money(grossSalary),
    deductionAmount: money(deductionAmount),
    netSalary: money(netSalary),
  };
}
