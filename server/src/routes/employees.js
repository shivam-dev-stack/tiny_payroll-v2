import { Router } from "express";
import { z } from "zod";
import pool from "../db/pool.js";

const router = Router();

const employeeSchema = z.object({
  fullName: z.string().min(2),
  email: z.string().email().optional(),
  designation: z.string().optional(),
  baseSalary: z.coerce.number().min(0),
  overtimeRate: z.coerce.number().min(0),
  pan: z.string().optional(),
  uan: z.string().optional(),
  esicId: z.string().optional(),
  bankAccount: z.string().optional(),
  ifsc: z.string().optional(),
  dob: z.string().date().optional(),
  joiningDate: z.string().date().optional(),
});

// GET /api/employees — List all employees
router.get("/", async (req, res, next) => {
  try {
    const result = await pool.query(
      `SELECT id, workspace_id, full_name, email, designation, base_salary, 
              overtime_rate, pan, uan, esic_id, active, created_at
       FROM employees
       WHERE workspace_id = $1 AND active = TRUE
       ORDER BY created_at DESC`,
      [req.workspace.id]
    );
    res.json({ employees: result.rows });
  } catch (error) {
    console.error("Get employees error:", error);
    next(error);
  }
});

// POST /api/employees — Create new employee
router.post("/", async (req, res, next) => {
  try {
    const input = employeeSchema.parse(req.body);
    const result = await pool.query(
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
      ]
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
    const empResult = await pool.query(
      `SELECT id, workspace_id, full_name, email, designation, base_salary,
              overtime_rate, pan, uan, esic_id, bank_account, ifsc, dob,
              joining_date, active, created_at
       FROM employees WHERE id = $1 AND workspace_id = $2`,
      [req.params.id, req.workspace.id]
    );

    if (empResult.rows.length === 0) {
      return res.status(404).json({ message: "Employee not found" });
    }

    // Get leave balance
    const balanceResult = await pool.query(
      `SELECT lt.id, lt.name, lt.max_days_per_year,
              COALESCE(lt.max_days_per_year - 
               (SELECT COALESCE(SUM(days_requested), 0) 
                FROM leave_requests 
                WHERE employee_id = $1 AND leave_type_id = lt.id AND status = 'approved'), 0) as available_days
       FROM leave_types lt
       WHERE lt.workspace_id = $2 AND lt.active = TRUE`,
      [req.params.id, req.workspace.id]
    );

    res.json({
      employee: empResult.rows[0],
      leaveBalance: balanceResult.rows,
    });
  } catch (error) {
    console.error("Get employee detail error:", error);
    next(error);
  }
});

// PATCH /api/employees/:id — Update employee
router.patch("/:id", async (req, res, next) => {
  try {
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

    const result = await pool.query(query, values);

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
router.delete("/:id", async (req, res, next) => {
  try {
    const result = await pool.query(
      `UPDATE employees SET active = FALSE WHERE id = $1 AND workspace_id = $2`,
      [req.params.id, req.workspace.id]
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
