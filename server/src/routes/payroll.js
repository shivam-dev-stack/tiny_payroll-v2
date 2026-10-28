import { Router } from "express";
import { z } from "zod";
import pool from "../db/pool.js";
import { calculateIndianPayroll } from "../utils.js";
import { requireRole } from "../middleware/auth.js";

const router = Router();

const payrollItemSchema = z.object({
  employeeId: z.string().uuid(),
  workingDays: z.coerce.number().positive().default(26),
  paidLeaveDays: z.coerce.number().min(0).default(0),
  unpaidAbsenceDays: z.coerce.number().min(0).default(0),
  lossOfPayDays: z.coerce.number().min(0).default(0),
  overtimeHours: z.coerce.number().min(0).default(0),
  festivalBonus: z.coerce.number().min(0).default(0),
  otherBonus: z.coerce.number().min(0).default(0),
  otherDeductions: z.coerce.number().min(0).default(0),
});

const createRunSchema = z.object({
  payrollMonth: z.string().regex(/^\d{4}-\d{2}$/),
  notes: z.string().optional(),
  items: z.array(payrollItemSchema).min(1),
});

const updateItemSchema = z.object({
  festivalBonus: z.coerce.number().optional(),
  otherBonus: z.coerce.number().optional(),
  otherDeductions: z.coerce.number().optional(),
});

// GET /api/payroll/runs — List payroll runs
router.get("/runs", async (req, res, next) => {
  try {
    const result = await pool.query(
      `SELECT pr.id, pr.payroll_month, pr.financial_year, pr.status, 
              pr.notes, pr.finalized_at, pr.locked, pr.created_at,
              COUNT(DISTINCT pi.id) as employee_count,
              COALESCE(SUM(pi.gross_salary), 0) as total_gross_salary,
              COALESCE(SUM(pi.net_salary), 0) as total_net_salary
       FROM payroll_runs pr
       LEFT JOIN payroll_items pi ON pi.payroll_run_id = pr.id
       WHERE pr.workspace_id = $1
       GROUP BY pr.id
       ORDER BY pr.payroll_month DESC`,
      [req.workspace.id]
    );
    res.json({ payrollRuns: result.rows });
  } catch (error) {
    console.error("Get payroll runs error:", error);
    next(error);
  }
});

// POST /api/payroll/runs — Create draft payroll run
router.post("/runs", requireRole("owner", "admin", "hr"), async (req, res, next) => {
  const client = await pool.connect();
  let transactionStarted = false;
  try {
    const input = createRunSchema.parse(req.body);
    const monthDate = `${input.payrollMonth}-01`;

    await client.query("BEGIN");
    transactionStarted = true;
    await client.query("SELECT set_config('app.workspace_id', $1, true)", [
      req.workspace.id,
    ]);

    // Get payroll settings
    const settingsResult = await client.query(
      `SELECT * FROM payroll_settings WHERE workspace_id = $1`,
      [req.workspace.id]
    );
    const settings = settingsResult.rows[0];

    if (!settings) {
      await client.query("ROLLBACK");
      transactionStarted = false;
      return res
        .status(400)
        .json({ message: "Payroll settings not configured" });
    }

    // Determine financial year (April-March)
    const date = new Date(monthDate);
    const month = date.getMonth() + 1;
    const year = date.getFullYear();
    const financialYear =
      month >= 4 ? `${year}-${year + 1}` : `${year - 1}-${year}`;

    // Create payroll run
    const runResult = await client.query(
      `INSERT INTO payroll_runs AS existing_run
       (workspace_id, payroll_month, financial_year, status)
       VALUES ($1, $2, $3, 'draft')
       ON CONFLICT (workspace_id, payroll_month) 
       DO UPDATE SET notes = $4, status = 'draft'
       WHERE existing_run.locked = FALSE
       RETURNING id, payroll_month, financial_year, status, created_at`,
      [req.workspace.id, monthDate, financialYear, input.notes]
    );
    if (runResult.rows.length === 0) {
      await client.query("ROLLBACK");
      transactionStarted = false;
      return res.status(409).json({
        message: "This payroll month is already finalized and cannot be changed",
      });
    }
    const runId = runResult.rows[0].id;

    // Get employees and attendance data
    const empIds = input.items.map((item) => item.employeeId);
    const empsResult = await client.query(
      `SELECT id, full_name, base_salary, overtime_rate 
       FROM employees 
       WHERE workspace_id = $1 AND active = TRUE AND id = ANY($2::uuid[])`,
      [req.workspace.id, empIds]
    );

    const empById = new Map(empsResult.rows.map((e) => [e.id, e]));

    // Upsert payroll items
    const savedItems = [];
    for (const item of input.items) {
      const emp = empById.get(item.employeeId);
      if (!emp) {
        throw new Error(`Employee ${item.employeeId} not found`);
      }

      // Calculate salary with Indian deductions
      const calculated = calculateIndianPayroll({
        baseSalary: emp.base_salary,
        overtimeRate: emp.overtime_rate,
        workingDays: item.workingDays,
        paidLeaveDays: item.paidLeaveDays,
        lossOfPayDays: item.lossOfPayDays,
        overtimeHours: item.overtimeHours,
        festivalBonus: item.festivalBonus,
        otherBonus: item.otherBonus,
        otherDeductions: item.otherDeductions,
        pfPercentage: settings.pf_percentage,
        pfThreshold: settings.pf_threshold_salary,
        esicPercentage: settings.esic_percentage,
        esicThreshold: settings.esic_threshold_salary,
        taxRegime: settings.tax_regime,
      });

      const itemResult = await client.query(
        `INSERT INTO payroll_items 
         (payroll_run_id, employee_id, working_days, paid_leave_days,
          unpaid_absence_days, loss_of_pay_days, overtime_hours,
          festival_bonus, other_bonus, other_deductions,
          base_salary, overtime_rate, basic_salary,
          dearness_allowance, house_rent_allowance, gross_salary,
          pf_deduction, esic_deduction, income_tax,
          other_tax, total_deduction, net_salary, payment_status)
         VALUES 
         ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10,
          $11, $12, $13, $14, $15, $16,
          $17, $18, $19, $20, $21, $22, 'pending')
         ON CONFLICT (payroll_run_id, employee_id)
         DO UPDATE SET
           working_days = EXCLUDED.working_days,
           paid_leave_days = EXCLUDED.paid_leave_days,
           loss_of_pay_days = EXCLUDED.loss_of_pay_days,
           overtime_hours = EXCLUDED.overtime_hours,
           festival_bonus = EXCLUDED.festival_bonus,
           other_bonus = EXCLUDED.other_bonus,
           other_deductions = EXCLUDED.other_deductions,
           basic_salary = EXCLUDED.basic_salary,
           gross_salary = EXCLUDED.gross_salary,
           pf_deduction = EXCLUDED.pf_deduction,
           esic_deduction = EXCLUDED.esic_deduction,
           income_tax = EXCLUDED.income_tax,
           total_deduction = EXCLUDED.total_deduction,
           net_salary = EXCLUDED.net_salary
         RETURNING *`,
        [
          runId,
          item.employeeId,
          item.workingDays,
          item.paidLeaveDays,
          item.unpaidAbsenceDays,
          item.lossOfPayDays,
          item.overtimeHours,
          item.festivalBonus,
          item.otherBonus,
          item.otherDeductions,
          emp.base_salary,
          emp.overtime_rate,
          calculated.basicSalary,
          calculated.dearnessAllowance,
          calculated.houseRentAllowance,
          calculated.grossSalary,
          calculated.pfDeduction,
          calculated.esicDeduction,
          calculated.incomeTax,
          0, // other_tax
          calculated.totalDeduction,
          calculated.netSalary,
        ]
      );
      savedItems.push(itemResult.rows[0]);
    }

    await client.query("COMMIT");
    transactionStarted = false;

    res.status(201).json({
      payrollRun: runResult.rows[0],
      items: savedItems,
    });
  } catch (error) {
    if (transactionStarted) {
      await client.query("ROLLBACK");
    }
    console.error("Create payroll run error:", error);
    if (error.message.includes("not found")) {
      return res.status(400).json({ message: error.message });
    }
    next(error);
  } finally {
    client.release();
  }
});

// GET /api/payroll/runs/:id — Get payroll run details
router.get("/runs/:id", async (req, res, next) => {
  try {
    const runResult = await pool.query(
      `SELECT * FROM payroll_runs WHERE id = $1 AND workspace_id = $2`,
      [req.params.id, req.workspace.id]
    );

    if (runResult.rows.length === 0) {
      return res.status(404).json({ message: "Payroll run not found" });
    }

    const itemsResult = await pool.query(
      `SELECT pi.*, e.full_name, e.designation
       FROM payroll_items pi
       JOIN employees e ON e.id = pi.employee_id
       WHERE pi.payroll_run_id = $1
       ORDER BY e.full_name ASC`,
      [req.params.id]
    );

    res.json({
      payrollRun: runResult.rows[0],
      items: itemsResult.rows,
    });
  } catch (error) {
    console.error("Get payroll run error:", error);
    next(error);
  }
});

// PATCH /api/payroll/runs/:id/items/:itemId — Update payroll item
router.patch(
  "/runs/:id/items/:itemId",
  requireRole("owner", "admin", "hr"),
  async (req, res, next) => {
    try {
      const input = updateItemSchema.parse(req.body);

      // Check if run is locked
      const runCheck = await pool.query(
        `SELECT locked FROM payroll_runs WHERE id = $1 AND workspace_id = $2`,
        [req.params.id, req.workspace.id]
      );

      if (runCheck.rows.length === 0) {
        return res.status(404).json({ message: "Payroll run not found" });
      }

      if (runCheck.rows[0].locked) {
        return res
          .status(400)
          .json({ message: "Cannot edit a finalized payroll run" });
      }

      // Update item (partial - only certain fields editable)
      const updates = [];
      const values = [req.params.itemId, req.params.id];
      let paramCount = 3;

      if (input.festivalBonus !== undefined) {
        updates.push(`festival_bonus = $${paramCount++}`);
        values.push(input.festivalBonus);
      }
      if (input.otherBonus !== undefined) {
        updates.push(`other_bonus = $${paramCount++}`);
        values.push(input.otherBonus);
      }
      if (input.otherDeductions !== undefined) {
        updates.push(`other_deductions = $${paramCount++}`);
        values.push(input.otherDeductions);
      }

      if (updates.length === 0) {
        return res.status(400).json({ message: "No fields to update" });
      }

      const query = `UPDATE payroll_items
        SET ${updates.join(", ")}
        WHERE id = $1 AND payroll_run_id = $2
        RETURNING *`;

      const result = await pool.query(query, values);

      if (result.rows.length === 0) {
        return res.status(404).json({ message: "Payroll item not found" });
      }

      res.json({ item: result.rows[0] });
    } catch (error) {
      console.error("Update payroll item error:", error);
      next(error);
    }
  }
);

// POST /api/payroll/runs/:id/finalize — Finalize payroll (lock & approve)
router.post(
  "/runs/:id/finalize",
  requireRole("owner", "admin"),
  async (req, res, next) => {
    try {
      const result = await pool.query(
        `UPDATE payroll_runs 
         SET status = 'finalized', locked = TRUE, finalized_at = NOW(), approved_by = $1
         WHERE id = $2 AND workspace_id = $3
         RETURNING *`,
        [req.user.id, req.params.id, req.workspace.id]
      );

      if (result.rows.length === 0) {
        return res.status(404).json({ message: "Payroll run not found" });
      }

      res.json({ payrollRun: result.rows[0] });
    } catch (error) {
      console.error("Finalize payroll error:", error);
      next(error);
    }
  }
);

export default router;
