import { Router } from "express";
import { z } from "zod";
import { isValidUuid, queryWithContext, withWorkspaceTransaction } from "../db/pool.js";
import { requireRole } from "../middleware/auth.js";

const router = Router();

const emptyToUndefined = (val) => (val === "" ? undefined : val);

const employeeSchema = z.object({
  fullName: z.string().trim().min(2),
  email: z.preprocess(emptyToUndefined, z.string().email().optional()),
  designation: z.preprocess(emptyToUndefined, z.string().trim().optional()),
  baseSalary: z.coerce.number().min(0),
  overtimeRate: z.coerce.number().min(0),
  pan: z.preprocess(emptyToUndefined, z.string().trim().optional()),
  uan: z.preprocess(emptyToUndefined, z.string().trim().optional()),
  esicId: z.preprocess(emptyToUndefined, z.string().trim().optional()),
  bankAccount: z.preprocess(emptyToUndefined, z.string().trim().optional()),
  ifsc: z.preprocess(emptyToUndefined, z.string().trim().optional()),
  dob: z.preprocess(emptyToUndefined, z.string().date().optional()),
  joiningDate: z.preprocess(emptyToUndefined, z.string().date().optional()),
});

const listQuerySchema = z.object({
  page: z.coerce.number().int().min(1).optional(),
  pageSize: z.coerce.number().int().min(1).max(100).optional(),
  search: z.string().trim().optional(),
});

// GET /api/employees — List active employees (supports optional pagination & search)
router.get("/", async (req, res, next) => {
  try {
    const { page, pageSize, search } = listQuerySchema.parse(req.query);
    const shouldPaginate = page !== undefined || pageSize !== undefined;
    const currentPage = page ?? 1;
    const limit = pageSize ?? 20;
    const offset = (currentPage - 1) * limit;

    const conditions = ["workspace_id = $1", "active = TRUE"];
    const baseParams = [req.workspace.id];
    if (search) {
      baseParams.push(`%${search}%`);
      const idx = baseParams.length;
      conditions.push(
        `(full_name ILIKE $${idx} OR email ILIKE $${idx} OR designation ILIKE $${idx})`
      );
    }
    const whereClause = conditions.join(" AND ");

    const data = await withWorkspaceTransaction(req.workspace.id, async (client) => {
      if (!shouldPaginate) {
        const result = await client.query(
          `SELECT id, workspace_id, full_name, email, designation, base_salary, 
                  overtime_rate, pan, uan, esic_id, active, created_at
           FROM employees
           WHERE ${whereClause}
           ORDER BY created_at DESC`,
          baseParams
        );
        const total = result.rows.length;
        return {
          employees: result.rows,
          pagination: {
            page: 1,
            pageSize: total,
            total,
            totalPages: total > 0 ? 1 : 0,
          },
        };
      }

      const countResult = await client.query(
        `SELECT COUNT(*)::int AS total FROM employees WHERE ${whereClause}`,
        baseParams
      );
      const total = countResult.rows[0].total;
      const totalPages = Math.ceil(total / limit);

      const listResult = await client.query(
        `SELECT id, workspace_id, full_name, email, designation, base_salary, 
                overtime_rate, pan, uan, esic_id, active, created_at
         FROM employees
         WHERE ${whereClause}
         ORDER BY created_at DESC
         LIMIT $${baseParams.length + 1} OFFSET $${baseParams.length + 2}`,
        [...baseParams, limit, offset]
      );

      return {
        employees: listResult.rows,
        pagination: {
          page: currentPage,
          pageSize: limit,
          total,
          totalPages,
        },
      };
    });

    res.json(data);
  } catch (error) {
    console.error("Get employees error:", error);
    next(error);
  }
});

// POST /api/employees — Create new employee
router.post("/", requireRole("owner", "admin", "hr"), async (req, res, next) => {
  try {
    const input = employeeSchema.parse(req.body);
    const result = await queryWithContext(
      `INSERT INTO employees 
       (workspace_id, full_name, email, designation, base_salary, overtime_rate,
        pan, uan, esic_id, bank_account, ifsc, dob, joining_date)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
       RETURNING id, workspace_id, full_name, email, designation, base_salary, 
                 overtime_rate, pan, uan, esic_id, active, created_at`,
      [
        req.workspace.id,
        input.fullName,
        input.email || null,
        input.designation || null,
        input.baseSalary,
        input.overtimeRate,
        input.pan || null,
        input.uan || null,
        input.esicId || null,
        input.bankAccount || null,
        input.ifsc || null,
        input.dob || null,
        input.joiningDate || null,
      ],
      req.workspace.id
    );
    res.status(201).json({ employee: result.rows[0] });
  } catch (error) {
    console.error("Create employee error:", error);
    if (error.code === "23505") {
      return res
        .status(409)
        .json({ message: "Email already exists in this workspace" });
    }
    next(error);
  }
});

// GET /api/employees/:id — Get employee detail + leave balance
router.get("/:id", async (req, res, next) => {
  try {
    if (!isValidUuid(req.params.id)) {
      return res.status(400).json({ message: "Invalid employee ID" });
    }

    const data = await withWorkspaceTransaction(req.workspace.id, async (client) => {
      const empResult = await client.query(
        `SELECT id, workspace_id, full_name, email, designation, base_salary,
                overtime_rate, pan, uan, esic_id, bank_account, ifsc, dob,
                joining_date, active, created_at
         FROM employees WHERE id = $1 AND workspace_id = $2`,
        [req.params.id, req.workspace.id]
      );

      if (empResult.rows.length === 0) {
        return null;
      }

      // Get leave balance
      const balanceResult = await client.query(
        `SELECT lt.id, lt.name, lt.max_days_per_year,
                COALESCE(lt.max_days_per_year - 
                 (SELECT COALESCE(SUM(days_requested), 0) 
                  FROM leave_requests 
                  WHERE employee_id = $1 AND leave_type_id = lt.id AND status = 'approved'), 0) as available_days
         FROM leave_types lt
         WHERE lt.workspace_id = $2 AND lt.active = TRUE`,
        [req.params.id, req.workspace.id]
      );

      return {
        employee: empResult.rows[0],
        leaveBalance: balanceResult.rows,
      };
    });

    if (!data) {
      return res.status(404).json({ message: "Employee not found" });
    }

    res.json(data);
  } catch (error) {
    console.error("Get employee detail error:", error);
    next(error);
  }
});

// PATCH /api/employees/:id — Update employee
router.patch("/:id", requireRole("owner", "admin", "hr"), async (req, res, next) => {
  try {
    if (!isValidUuid(req.params.id)) {
      return res.status(400).json({ message: "Invalid employee ID" });
    }

    const input = employeeSchema.partial().parse(req.body);

    const updates = [];
    const values = [req.params.id, req.workspace.id];
    let paramCount = 3;

    if (input.fullName !== undefined) {
      updates.push(`full_name = $${paramCount++}`);
      values.push(input.fullName);
    }
    if (input.email !== undefined) {
      updates.push(`email = $${paramCount++}`);
      values.push(input.email);
    }
    if (input.designation !== undefined) {
      updates.push(`designation = $${paramCount++}`);
      values.push(input.designation);
    }
    if (input.baseSalary !== undefined) {
      updates.push(`base_salary = $${paramCount++}`);
      values.push(input.baseSalary);
    }
    if (input.overtimeRate !== undefined) {
      updates.push(`overtime_rate = $${paramCount++}`);
      values.push(input.overtimeRate);
    }
    if (input.pan !== undefined) {
      updates.push(`pan = $${paramCount++}`);
      values.push(input.pan);
    }
    if (input.uan !== undefined) {
      updates.push(`uan = $${paramCount++}`);
      values.push(input.uan);
    }
    if (input.esicId !== undefined) {
      updates.push(`esic_id = $${paramCount++}`);
      values.push(input.esicId);
    }
    if (input.bankAccount !== undefined) {
      updates.push(`bank_account = $${paramCount++}`);
      values.push(input.bankAccount);
    }
    if (input.ifsc !== undefined) {
      updates.push(`ifsc = $${paramCount++}`);
      values.push(input.ifsc);
    }
    if (input.dob !== undefined) {
      updates.push(`dob = $${paramCount++}`);
      values.push(input.dob);
    }
    if (input.joiningDate !== undefined) {
      updates.push(`joining_date = $${paramCount++}`);
      values.push(input.joiningDate);
    }

    if (updates.length === 0) {
      return res.status(400).json({ message: "No fields to update" });
    }

    const query = `UPDATE employees
      SET ${updates.join(", ")}
      WHERE id = $1 AND workspace_id = $2
      RETURNING id, workspace_id, full_name, email, designation, base_salary,
                overtime_rate, pan, uan, esic_id, active, created_at`;

    const result = await queryWithContext(query, values, req.workspace.id);

    if (result.rows.length === 0) {
      return res.status(404).json({ message: "Employee not found" });
    }

    res.json({ employee: result.rows[0] });
  } catch (error) {
    console.error("Update employee error:", error);
    if (error.code === "23505") {
      return res
        .status(409)
        .json({ message: "Email already exists in this workspace" });
    }
    next(error);
  }
});

// DELETE /api/employees/:id — Soft delete employee
router.delete("/:id", requireRole("owner", "admin", "hr"), async (req, res, next) => {
  try {
    if (!isValidUuid(req.params.id)) {
      return res.status(400).json({ message: "Invalid employee ID" });
    }

    const result = await queryWithContext(
      `UPDATE employees SET active = FALSE WHERE id = $1 AND workspace_id = $2`,
      [req.params.id, req.workspace.id],
      req.workspace.id
    );

    if (result.rowCount === 0) {
      return res.status(404).json({ message: "Employee not found" });
    }

    res.status(204).send();
  } catch (error) {
    console.error("Delete employee error:", error);
    next(error);
  }
});

export default router;
