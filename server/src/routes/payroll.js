import { Router } from "express";
import { z } from "zod";
import {
  isValidUuid,
  setWorkspaceContext,
  withWorkspaceTransaction,
} from "../db/pool.js";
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
  items: z
    .array(payrollItemSchema)
    .min(1)
    .refine(
      (items) => new Set(items.map((i) => i.employeeId)).size === items.length,
      { message: "Duplicate employeeId entries are not allowed" }
    ),
});

const updateItemSchema = z
  .object({
    workingDays: z.coerce.number().positive().optional(),
    lossOfPayDays: z.coerce.number().min(0).optional(),
    overtimeHours: z.coerce.number().min(0).optional(),
    festivalBonus: z.coerce.number().min(0).optional(),
    otherBonus: z.coerce.number().min(0).optional(),
    otherDeductions: z.coerce.number().min(0).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "No fields to update",
  });

const listRunsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).optional(),
  pageSize: z.coerce.number().int().min(1).max(100).optional(),
});

// GET /api/payroll/runs — List payroll runs (supports optional pagination)
router.get("/runs", async (req, res, next) => {
  try {
    const { page, pageSize } = listRunsQuerySchema.parse(req.query);
    const shouldPaginate = page !== undefined || pageSize !== undefined;
    const currentPage = page ?? 1;
    const limit = pageSize ?? 20;
    const offset = (currentPage - 1) * limit;

    const data = await withWorkspaceTransaction(
      req.workspace.id,
      async (client) => {
        if (!shouldPaginate) {
          const result = await client.query(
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
          const total = result.rows.length;
          return {
            payrollRuns: result.rows,
            pagination: {
              page: 1,
              pageSize: total,
              total,
              totalPages: total > 0 ? 1 : 0,
            },
          };
        }

        const countResult = await client.query(
          `SELECT COUNT(*)::int AS total FROM payroll_runs WHERE workspace_id = $1`,
          [req.workspace.id]
        );
        const total = countResult.rows[0].total;
        const totalPages = Math.ceil(total / limit);

        const listResult = await client.query(
          `SELECT pr.id, pr.payroll_month, pr.financial_year, pr.status, 
                  pr.notes, pr.finalized_at, pr.locked, pr.created_at,
                  COUNT(DISTINCT pi.id) as employee_count,
                  COALESCE(SUM(pi.gross_salary), 0) as total_gross_salary,
                  COALESCE(SUM(pi.net_salary), 0) as total_net_salary
           FROM payroll_runs pr
           LEFT JOIN payroll_items pi ON pi.payroll_run_id = pr.id
           WHERE pr.workspace_id = $1
           GROUP BY pr.id
           ORDER BY pr.payroll_month DESC
           LIMIT $2 OFFSET $3`,
          [req.workspace.id, limit, offset]
        );

        return {
          payrollRuns: listResult.rows,
          pagination: {
            page: currentPage,
            pageSize: limit,
            total,
            totalPages,
          },
        };
      }
    );

    res.json(data);
  } catch (error) {
    console.error("Get payroll runs error:", error);
    next(error);
  }
});

// POST /api/payroll/runs — Create or update draft payroll run
router.post(
  "/runs",
  requireRole("owner", "admin", "hr"),
  async (req, res, next) => {
    try {
      const input = createRunSchema.parse(req.body);
      const [yearStr, monthStr] = input.payrollMonth.split("-");
      const year = Number(yearStr);
      const month = Number(monthStr);
      const monthDate = `${input.payrollMonth}-01`;

      // Determine financial year (April-March) without UTC/local Date drift
      const financialYear =
        month >= 4 ? `${year}-${year + 1}` : `${year - 1}-${year}`;

      const outcome = await withWorkspaceTransaction(
        req.workspace.id,
        async (client) => {
          // Get payroll settings
          const settingsResult = await client.query(
            `SELECT * FROM payroll_settings WHERE workspace_id = $1`,
            [req.workspace.id]
          );
          const settings = settingsResult.rows[0];

          if (!settings) {
            return { status: 400, message: "Payroll settings not configured" };
          }

          // Create or update draft payroll run (preserve existing notes if omitted)
          const runResult = await client.query(
            `INSERT INTO payroll_runs AS existing_run
             (workspace_id, payroll_month, financial_year, status, notes)
             VALUES ($1, $2, $3, 'draft', $4)
             ON CONFLICT (workspace_id, payroll_month)
             DO UPDATE SET
               notes = COALESCE($4, existing_run.notes),
               status = 'draft'
             WHERE existing_run.locked = FALSE
             RETURNING id, payroll_month, financial_year, status, notes, locked, created_at`,
            [req.workspace.id, monthDate, financialYear, input.notes ?? null]
          );

          if (runResult.rows.length === 0) {
            return {
              status: 409,
              message:
                "This payroll month is already finalized and cannot be changed",
            };
          }

          const runId = runResult.rows[0].id;

          // Fetch employees in this workspace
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
              const err = new Error(`Employee ${item.employeeId} not found`);
              err.statusCode = 400;
              throw err;
            }

            const effectiveLopDays =
              item.lossOfPayDays > 0
                ? item.lossOfPayDays
                : item.unpaidAbsenceDays;

            const calculated = calculateIndianPayroll({
              baseSalary: emp.base_salary,
              overtimeRate: emp.overtime_rate,
              workingDays: item.workingDays,
              paidLeaveDays: item.paidLeaveDays,
              lossOfPayDays: effectiveLopDays,
              overtimeHours: item.overtimeHours,
              festivalBonus: item.festivalBonus,
              otherBonus: item.otherBonus,
              otherDeductions: item.otherDeductions,
              pfPercentage: settings.pf_percentage,
              pfThreshold: settings.pf_threshold_salary,
              esicPercentage: settings.esic_percentage,
              esicThreshold: settings.esic_threshold_salary,
              esicApplicable: settings.esic_applicable,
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
                 unpaid_absence_days = EXCLUDED.unpaid_absence_days,
                 loss_of_pay_days = EXCLUDED.loss_of_pay_days,
                 overtime_hours = EXCLUDED.overtime_hours,
                 festival_bonus = EXCLUDED.festival_bonus,
                 other_bonus = EXCLUDED.other_bonus,
                 other_deductions = EXCLUDED.other_deductions,
                 base_salary = EXCLUDED.base_salary,
                 overtime_rate = EXCLUDED.overtime_rate,
                 basic_salary = EXCLUDED.basic_salary,
                 dearness_allowance = EXCLUDED.dearness_allowance,
                 house_rent_allowance = EXCLUDED.house_rent_allowance,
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
                effectiveLopDays,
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

          return {
            status: 201,
            body: {
              payrollRun: runResult.rows[0],
              items: savedItems,
            },
          };
        }
      );

      if (outcome.body) {
        return res.status(outcome.status).json(outcome.body);
      }
      return res.status(outcome.status).json({ message: outcome.message });
    } catch (error) {
      console.error("Create payroll run error:", error);
      next(error);
    }
  }
);

// GET /api/payroll/runs/:id — Get payroll run details
router.get("/runs/:id", async (req, res, next) => {
  try {
    if (!isValidUuid(req.params.id)) {
      return res.status(400).json({ message: "Invalid payroll run ID" });
    }

    const data = await withWorkspaceTransaction(
      req.workspace.id,
      async (client) => {
        const runResult = await client.query(
          `SELECT * FROM payroll_runs WHERE id = $1 AND workspace_id = $2`,
          [req.params.id, req.workspace.id]
        );

        if (runResult.rows.length === 0) {
          return null;
        }

        const itemsResult = await client.query(
          `SELECT pi.*, e.full_name, e.designation
           FROM payroll_items pi
           JOIN employees e ON e.id = pi.employee_id
           WHERE pi.payroll_run_id = $1
           ORDER BY e.full_name ASC`,
          [req.params.id]
        );

        return {
          payrollRun: runResult.rows[0],
          items: itemsResult.rows,
        };
      }
    );

    if (!data) {
      return res.status(404).json({ message: "Payroll run not found" });
    }

    res.json(data);
  } catch (error) {
    console.error("Get payroll run error:", error);
    next(error);
  }
});

// PATCH /api/payroll/runs/:id/items/:itemId — Update payroll item and recalculate totals
router.patch(
  "/runs/:id/items/:itemId",
  requireRole("owner", "admin", "hr"),
  async (req, res, next) => {
    try {
      if (!isValidUuid(req.params.id) || !isValidUuid(req.params.itemId)) {
        return res.status(400).json({ message: "Invalid payroll or item ID" });
      }

      const input = updateItemSchema.parse(req.body);

      const outcome = await withWorkspaceTransaction(
        req.workspace.id,
        async (client) => {
          const runCheck = await client.query(
            `SELECT locked FROM payroll_runs WHERE id = $1 AND workspace_id = $2`,
            [req.params.id, req.workspace.id]
          );

          if (runCheck.rows.length === 0) {
            return { status: 404, message: "Payroll run not found" };
          }

          if (runCheck.rows[0].locked) {
            return {
              status: 409,
              message: "Cannot edit a finalized payroll run",
            };
          }

          const existingResult = await client.query(
            `SELECT * FROM payroll_items WHERE id = $1 AND payroll_run_id = $2`,
            [req.params.itemId, req.params.id]
          );

          if (existingResult.rows.length === 0) {
            return { status: 404, message: "Payroll item not found" };
          }

          const settingsResult = await client.query(
            `SELECT * FROM payroll_settings WHERE workspace_id = $1`,
            [req.workspace.id]
          );
          const settings = settingsResult.rows[0];
          if (!settings) {
            return { status: 400, message: "Payroll settings not configured" };
          }

          const existing = existingResult.rows[0];
          const workingDays = input.workingDays ?? Number(existing.working_days);
          const lossOfPayDays =
            input.lossOfPayDays ?? Number(existing.loss_of_pay_days);
          const overtimeHours =
            input.overtimeHours ?? Number(existing.overtime_hours);
          const festivalBonus =
            input.festivalBonus ?? Number(existing.festival_bonus);
          const otherBonus = input.otherBonus ?? Number(existing.other_bonus);
          const otherDeductions =
            input.otherDeductions ?? Number(existing.other_deductions);

          const calculated = calculateIndianPayroll({
            baseSalary: existing.base_salary,
            overtimeRate: existing.overtime_rate,
            workingDays,
            lossOfPayDays,
            overtimeHours,
            festivalBonus,
            otherBonus,
            otherDeductions,
            dearnessAllowance: existing.dearness_allowance,
            houseRentAllowance: existing.house_rent_allowance,
            pfPercentage: settings.pf_percentage,
            pfThreshold: settings.pf_threshold_salary,
            esicPercentage: settings.esic_percentage,
            esicThreshold: settings.esic_threshold_salary,
            esicApplicable: settings.esic_applicable,
            taxRegime: settings.tax_regime,
          });

          await setWorkspaceContext(client, req.workspace.id);
          const result = await client.query(
            `UPDATE payroll_items
             SET working_days = $1,
                 loss_of_pay_days = $2,
                 overtime_hours = $3,
                 festival_bonus = $4,
                 other_bonus = $5,
                 other_deductions = $6,
                 basic_salary = $7,
                 gross_salary = $8,
                 pf_deduction = $9,
                 esic_deduction = $10,
                 income_tax = $11,
                 total_deduction = $12,
                 net_salary = $13
             WHERE id = $14 AND payroll_run_id = $15
             RETURNING *`,
            [
              workingDays,
              lossOfPayDays,
              overtimeHours,
              festivalBonus,
              otherBonus,
              otherDeductions,
              calculated.basicSalary,
              calculated.grossSalary,
              calculated.pfDeduction,
              calculated.esicDeduction,
              calculated.incomeTax,
              calculated.totalDeduction,
              calculated.netSalary,
              req.params.itemId,
              req.params.id,
            ]
          );

          return { status: 200, body: { item: result.rows[0] } };
        }
      );

      if (outcome.body) {
        return res.status(outcome.status).json(outcome.body);
      }
      return res.status(outcome.status).json({ message: outcome.message });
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
      if (!isValidUuid(req.params.id)) {
        return res.status(400).json({ message: "Invalid payroll run ID" });
      }

      const outcome = await withWorkspaceTransaction(
        req.workspace.id,
        async (client) => {
          const runCheck = await client.query(
            `SELECT id, locked FROM payroll_runs WHERE id = $1 AND workspace_id = $2`,
            [req.params.id, req.workspace.id]
          );

          if (runCheck.rows.length === 0) {
            return { status: 404, message: "Payroll run not found" };
          }

          if (runCheck.rows[0].locked) {
            return {
              status: 409,
              message: "Payroll run is already finalized",
            };
          }

          const countCheck = await client.query(
            `SELECT COUNT(*)::int AS count FROM payroll_items WHERE payroll_run_id = $1`,
            [req.params.id]
          );

          if (countCheck.rows[0].count === 0) {
            return {
              status: 400,
              message: "Cannot finalize an empty payroll run",
            };
          }

          const result = await client.query(
            `UPDATE payroll_runs
             SET status = 'finalized', locked = TRUE, finalized_at = NOW(), approved_by = $1
             WHERE id = $2 AND workspace_id = $3 AND locked = FALSE
             RETURNING *`,
            [req.user.id, req.params.id, req.workspace.id]
          );

          return { status: 200, body: { payrollRun: result.rows[0] } };
        }
      );

      if (outcome.body) {
        return res.status(outcome.status).json(outcome.body);
      }
      return res.status(outcome.status).json({ message: outcome.message });
    } catch (error) {
      console.error("Finalize payroll error:", error);
      next(error);
    }
  }
);

export default router;
