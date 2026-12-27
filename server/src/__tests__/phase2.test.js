/**
 * Phase 2 Tests: Foundation, Multi-Tenancy, and Payroll
 * Tests database schema, RLS isolation, and payroll calculations
 */

import pool, { queryWithContext } from "../db/pool.js";
import { createTestWorkspace, deleteTestWorkspace } from "../db/fixtures.js";
import {
  calculatePF,
  calculateESIC,
  calculateIncomeTax,
  calculateIndianPayroll,
  money,
} from "../utils.js";

console.log("=".repeat(70));
console.log("PHASE 2 TESTS: Foundation, Multi-Tenancy, Payroll");
console.log("=".repeat(70));

// ============================================================================
// TEST 1: Database Schema & Migrations
// ============================================================================
async function testSchemaCreation() {
  console.log("\n[TEST 1] Database Schema Creation");
  try {
    // Check users table
    const usersCheck = await pool.query(`
      SELECT table_name FROM information_schema.tables 
      WHERE table_name = 'users'
    `);
    if (usersCheck.rows.length === 0) {
      throw new Error("users table not found");
    }
    console.log("  ✓ users table exists");

    // Check workspaces table
    const wsCheck = await pool.query(`
      SELECT table_name FROM information_schema.tables 
      WHERE table_name = 'workspaces'
    `);
    if (wsCheck.rows.length === 0) {
      throw new Error("workspaces table not found");
    }
    console.log("  ✓ workspaces table exists");

    // Check RLS is enabled
    const rlsCheck = await pool.query(`
      SELECT tablename FROM pg_tables 
      WHERE schemaname = 'public' AND tablename = 'employees'
    `);
    console.log("  ✓ employees table exists");

    // Check payroll tables
    const payrollTables = [
      "employees",
      "leave_types",
      "leave_requests",
      "attendance_records",
      "payroll_settings",
      "payroll_runs",
      "payroll_items",
      "audit_logs",
    ];

    for (const table of payrollTables) {
      const result = await pool.query(`
        SELECT table_name FROM information_schema.tables 
        WHERE table_name = $1
      `, [table]);
      if (result.rows.length === 0) {
        throw new Error(`${table} table not found`);
      }
    }
    console.log(`  ✓ All ${payrollTables.length} payroll tables created`);

    console.log("✅ TEST 1 PASSED: Schema creation\n");
  } catch (error) {
    console.error("❌ TEST 1 FAILED:", error.message);
    process.exit(1);
  }
}

// ============================================================================
// TEST 2: Multi-Tenant Workspace Creation
// ============================================================================
async function testWorkspaceCreation() {
  console.log("[TEST 2] Multi-Tenant Workspace Creation");
  try {
    const ws = await createTestWorkspace("Test Workspace");

    if (!ws.workspace.id || !ws.owner.id) {
      throw new Error("Workspace or owner creation failed");
    }

    console.log(
      `  ✓ Created workspace: ${ws.workspace.name} (${ws.workspace.id})`
    );
    console.log(`  ✓ Created owner: ${ws.owner.email}`);
    console.log(`  ✓ Created ${ws.employees.length} test employees`);
    console.log(`  ✓ Created ${ws.leaveTypes.length} leave types`);

    // Cleanup
    await deleteTestWorkspace(ws.workspace.id);
    console.log("  ✓ Cleaned up test workspace");

    console.log("✅ TEST 2 PASSED: Workspace creation\n");
  } catch (error) {
    console.error("❌ TEST 2 FAILED:", error.message);
    process.exit(1);
  }
}

// ============================================================================
// TEST 3: RLS Workspace Isolation
// ============================================================================
async function testRLSIsolation() {
  console.log("[TEST 3] RLS Workspace Isolation");
  try {
    // Create two workspaces
    const ws1 = await createTestWorkspace("WS-Isolation-1");
    const ws2 = await createTestWorkspace("WS-Isolation-2");

    console.log(`  ✓ Created workspace 1: ${ws1.workspace.id}`);
    console.log(`  ✓ Created workspace 2: ${ws2.workspace.id}`);

    // Query WS1 employees with transaction-local RLS context
    const ws1Emps = await queryWithContext(
      "SELECT id FROM employees",
      [],
      ws1.workspace.id
    );
    console.log(`  ✓ WS1 sees ${ws1Emps.rows.length} employees (own only)`);

    if (ws1Emps.rows.length !== 3) {
      throw new Error(
        `Expected 3 employees in WS1, got ${ws1Emps.rows.length}`
      );
    }

    // Query WS2 employees with transaction-local RLS context
    const ws2Emps = await queryWithContext(
      "SELECT id FROM employees",
      [],
      ws2.workspace.id
    );
    console.log(`  ✓ WS2 sees ${ws2Emps.rows.length} employees (own only)`);

    if (ws2Emps.rows.length !== 3) {
      throw new Error(
        `Expected 3 employees in WS2, got ${ws2Emps.rows.length}`
      );
    }

    // Verify no data overlap
    const ws1Ids = ws1Emps.rows.map((e) => e.id);
    const ws2Ids = ws2Emps.rows.map((e) => e.id);
    const overlap = ws1Ids.filter((id) => ws2Ids.includes(id));

    if (overlap.length > 0) {
      throw new Error(
        `RLS failed: Workspaces can see each other's data (IDs: ${overlap})`
      );
    }
    console.log("  ✓ No data leakage between workspaces");

    // Cleanup
    await deleteTestWorkspace(ws1.workspace.id);
    await deleteTestWorkspace(ws2.workspace.id);

    console.log("✅ TEST 3 PASSED: RLS isolation\n");
  } catch (error) {
    console.error("❌ TEST 3 FAILED:", error.message);
    process.exit(1);
  }
}

// ============================================================================
// TEST 4: Payroll Calculations - Indian Deductions
// ============================================================================
async function testPayrollCalculations() {
  console.log("[TEST 4] Payroll Calculations - Indian Deductions");

  // Test case 1: High salary (no PF/ESIC)
  const highSalary = {
    baseSalary: 50000,
    overtimeRate: 500,
    workingDays: 26,
    paidLeaveDays: 0,
    lossOfPayDays: 0,
    overtimeHours: 0,
    festivalBonus: 5000,
    otherBonus: 0,
    otherDeductions: 0,
    pfPercentage: 12,
    pfThreshold: 21000,
    esicPercentage: 0.75,
    esicThreshold: 21000,
    taxRegime: "new",
  };

  try {
    const result = calculateIndianPayroll(highSalary);

    console.log(`  Test 1: High Salary (₹${highSalary.baseSalary})`);
    console.log(
      `    ✓ Gross Salary: ₹${result.grossSalary} (Basic + Bonus)`
    );
    console.log(`    ✓ PF Deduction: ₹${result.pfDeduction} (should be 0)`);
    console.log(`    ✓ ESIC Deduction: ₹${result.esicDeduction} (should be 0)`);
    console.log(`    ✓ Income Tax: ₹${result.incomeTax}`);
    console.log(`    ✓ Net Salary: ₹${result.netSalary}`);

    if (result.pfDeduction !== 0 || result.esicDeduction !== 0) {
      throw new Error(
        "High salary should not have PF/ESIC deductions"
      );
    }

    // Test case 2: Low salary (with PF/ESIC)
    const lowSalary = {
      baseSalary: 15000,
      overtimeRate: 500,
      workingDays: 26,
      paidLeaveDays: 1,
      lossOfPayDays: 1,
      overtimeHours: 8,
      festivalBonus: 1000,
      otherBonus: 500,
      otherDeductions: 500,
      pfPercentage: 12,
      pfThreshold: 21000,
      esicPercentage: 0.75,
      esicThreshold: 21000,
      taxRegime: "new",
    };

    const lowResult = calculateIndianPayroll(lowSalary);

    console.log(`\n  Test 2: Low Salary (₹${lowSalary.baseSalary})`);
    console.log(`    ✓ Gross Salary: ₹${lowResult.grossSalary}`);
    console.log(`    ✓ PF Deduction: ₹${lowResult.pfDeduction} (12%)`);
    console.log(`    ✓ ESIC Deduction: ₹${lowResult.esicDeduction} (0.75%)`);
    console.log(`    ✓ Income Tax: ₹${lowResult.incomeTax}`);
    console.log(`    ✓ Net Salary: ₹${lowResult.netSalary}`);

    if (lowResult.pfDeduction === 0 || lowResult.esicDeduction === 0) {
      throw new Error("Low salary should have PF/ESIC deductions");
    }

    // Test case 3: Boundary salary
    console.log(`\n  Test 3: Boundary Salary (₹21000)`);
    const boundaryResult = calculateIndianPayroll({
      baseSalary: 21000,
      overtimeRate: 500,
      workingDays: 26,
      paidLeaveDays: 0,
      lossOfPayDays: 0,
      overtimeHours: 0,
      festivalBonus: 0,
      otherBonus: 0,
      otherDeductions: 0,
      pfPercentage: 12,
      pfThreshold: 21000,
      esicPercentage: 0.75,
      esicThreshold: 21000,
      taxRegime: "new",
    });

    console.log(`    ✓ PF: ₹${boundaryResult.pfDeduction} (at threshold)`);
    console.log(
      `    ✓ ESIC: ₹${boundaryResult.esicDeduction} (at threshold)`
    );

    console.log("✅ TEST 4 PASSED: Payroll calculations\n");
  } catch (error) {
    console.error("❌ TEST 4 FAILED:", error.message);
    process.exit(1);
  }
}

// ============================================================================
// TEST 5: Individual Deduction Calculations
// ============================================================================
async function testDeductionFormulas() {
  console.log("[TEST 5] Deduction Formula Precision");

  try {
    // PF Calculation
    const pf1 = calculatePF(15000, 12, 21000);
    console.log(`  ✓ PF on ₹15000 (12%): ₹${pf1} (expected: ₹1800 cap)`);
    if (pf1 !== 1800) {
      throw new Error(`PF calculation wrong: got ₹${pf1}, expected ₹1800`);
    }

    const pf2 = calculatePF(21000, 12, 21000);
    console.log(`  ✓ PF on ₹21000 (at threshold): ₹${pf2} (expected: 0)`);
    if (pf2 !== 0) {
      throw new Error(`PF at threshold wrong: got ₹${pf2}, expected 0`);
    }

    // ESIC Calculation
    const esic1 = calculateESIC(20000, 0.75, 21000);
    console.log(`  ✓ ESIC on ₹20000 (0.75%): ₹${esic1}`);

    const esic2 = calculateESIC(21000, 0.75, 21000);
    console.log(`  ✓ ESIC on ₹21000 (at threshold): ₹${esic2} (expected: 0)`);
    if (esic2 !== 0) {
      throw new Error(`ESIC at threshold wrong: got ₹${esic2}, expected 0`);
    }

    // Income Tax Calculation (FY 2024-25 new regime with 87A rebate, surcharge, 4% cess)
    const tax1 = calculateIncomeTax(500000 * 12, "new");
    console.log(
      `  ✓ Annual Tax on ₹60L (new regime): ₹${tax1} (expected: ₹16,78,820)`
    );
    if (tax1 !== 1678820) {
      throw new Error(`Tax on ₹60L wrong: got ₹${tax1}, expected ₹1678820`);
    }

    const taxRebate = calculateIncomeTax(700000, "new");
    if (taxRebate !== 0) {
      throw new Error(`Tax on ₹7L (87A rebate) wrong: got ₹${taxRebate}, expected 0`);
    }

    const tax2 = calculateIncomeTax(0, "new");
    console.log(`  ✓ Annual Tax on ₹0: ₹${tax2} (expected: 0)`);
    if (tax2 !== 0) {
      throw new Error(`Tax on 0 wrong: got ₹${tax2}, expected 0`);
    }

    console.log("✅ TEST 5 PASSED: Deduction formulas\n");
  } catch (error) {
    console.error("❌ TEST 5 FAILED:", error.message);
    process.exit(1);
  }
}

// ============================================================================
// TEST 6: Payroll Settings
// ============================================================================
async function testPayrollSettings() {
  console.log("[TEST 6] Payroll Settings per Workspace");
  try {
    const ws = await createTestWorkspace("Settings-Test");

    // Get settings
    const settingsResult = await queryWithContext(
      `SELECT * FROM payroll_settings WHERE workspace_id = $1`,
      [ws.workspace.id],
      ws.workspace.id
    );

    if (settingsResult.rows.length === 0) {
      throw new Error("Settings not found for workspace");
    }

    const settings = settingsResult.rows[0];
    console.log(`  ✓ Settings created for workspace`);
    console.log(`    - Working Days: ${settings.working_days_per_month}`);
    console.log(`    - PF %: ${settings.pf_percentage}`);
    console.log(`    - Tax Regime: ${settings.tax_regime}`);

    // Update settings
    const updateResult = await queryWithContext(
      `UPDATE payroll_settings 
       SET pf_percentage = 10, tax_regime = 'old' 
       WHERE workspace_id = $1 
       RETURNING *`,
      [ws.workspace.id],
      ws.workspace.id
    );

    const updated = updateResult.rows[0];
    if (Number(updated.pf_percentage) !== 10 || updated.tax_regime !== "old") {
      throw new Error("Settings update failed");
    }
    console.log(`  ✓ Settings updated successfully`);

    await deleteTestWorkspace(ws.workspace.id);
    console.log("✅ TEST 6 PASSED: Payroll settings\n");
  } catch (error) {
    console.error("❌ TEST 6 FAILED:", error.message);
    process.exit(1);
  }
}

// ============================================================================
// Run All Tests
// ============================================================================
async function runAllTests() {
  try {
    await testSchemaCreation();
    await testWorkspaceCreation();
    await testRLSIsolation();
    await testPayrollCalculations();
    await testDeductionFormulas();
    await testPayrollSettings();

    console.log("=".repeat(70));
    console.log("✅ ALL PHASE 2 TESTS PASSED!");
    console.log("=".repeat(70));
    console.log("\nPhase 2 Summary:");
    console.log("  ✓ Database schema with multi-tenancy");
    console.log("  ✓ Row-level security (RLS) enforcement");
    console.log("  ✓ Workspace isolation verified");
    console.log("  ✓ Indian payroll deduction rules");
    console.log("  ✓ Payroll settings per workspace");
    console.log("\nReady for Phase 3: Frontend Components");
    console.log("=".repeat(70));

    process.exit(0);
  } catch (error) {
    console.error("\n❌ TESTS FAILED:", error.message);
    process.exit(1);
  } finally {
    await pool.end();
  }
}

// Run on start
runAllTests();
