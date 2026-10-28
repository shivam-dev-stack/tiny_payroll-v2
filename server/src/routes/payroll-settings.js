import { Router } from "express";
import { z } from "zod";
import pool from "../db/pool.js";
import { requireAuth, requireWorkspace, requireRole } from "../middleware/auth.js";

const router = Router();

const payrollSettingsSchema = z.object({
  workingDaysPerMonth: z.number().positive(),
  overtimeMultiplier: z.number().min(1),
  pfPercentage: z.number().min(0).max(100),
  pfThresholdSalary: z.number().positive(),
  esicPercentage: z.number().min(0).max(100),
  esicThresholdSalary: z.number().positive(),
  esicApplicable: z.boolean(),
  gratuityEligible: z.boolean(),
  gratuityVestingYears: z.number().positive(),
  taxRegime: z.enum(["old", "new"]),
});

// GET /api/payroll-settings
router.get(
  "/",
  requireAuth,
  requireWorkspace,
  async (req, res, next) => {
    try {
      const result = await pool.query(
        `SELECT * FROM payroll_settings WHERE workspace_id = $1`,
        [req.workspace.id]
      );

      if (result.rows.length === 0) {
        return res.status(404).json({ message: "Settings not found" });
      }

      res.json({ settings: result.rows[0] });
    } catch (error) {
      console.error("Get payroll settings error:", error);
      return next(error);
    }
  }
);

// PATCH /api/payroll-settings
router.patch(
  "/",
  requireAuth,
  requireWorkspace,
  requireRole("owner", "admin", "hr"),
  async (req, res, next) => {
    try {
      const input = payrollSettingsSchema.partial().parse(req.body);

      const updates = [];
      const values = [req.workspace.id];
      let paramCount = 2;

      if (input.workingDaysPerMonth !== undefined) {
        updates.push(
          `working_days_per_month = $${paramCount++}`
        );
        values.push(input.workingDaysPerMonth);
      }
      if (input.overtimeMultiplier !== undefined) {
        updates.push(`overtime_multiplier = $${paramCount++}`);
        values.push(input.overtimeMultiplier);
      }
      if (input.pfPercentage !== undefined) {
        updates.push(`pf_percentage = $${paramCount++}`);
        values.push(input.pfPercentage);
      }
      if (input.pfThresholdSalary !== undefined) {
        updates.push(`pf_threshold_salary = $${paramCount++}`);
        values.push(input.pfThresholdSalary);
      }
      if (input.esicPercentage !== undefined) {
        updates.push(`esic_percentage = $${paramCount++}`);
        values.push(input.esicPercentage);
      }
      if (input.esicThresholdSalary !== undefined) {
        updates.push(`esic_threshold_salary = $${paramCount++}`);
        values.push(input.esicThresholdSalary);
      }
      if (input.esicApplicable !== undefined) {
        updates.push(`esic_applicable = $${paramCount++}`);
        values.push(input.esicApplicable);
      }
      if (input.gratuityEligible !== undefined) {
        updates.push(`gratuity_eligible = $${paramCount++}`);
        values.push(input.gratuityEligible);
      }
      if (input.gratuityVestingYears !== undefined) {
        updates.push(`gratuity_vesting_years = $${paramCount++}`);
        values.push(input.gratuityVestingYears);
      }
      if (input.taxRegime !== undefined) {
        updates.push(`tax_regime = $${paramCount++}`);
        values.push(input.taxRegime);
      }

      if (updates.length === 0) {
        return res.status(400).json({ message: "No fields to update" });
      }

      const query = `UPDATE payroll_settings
        SET ${updates.join(", ")}
        WHERE workspace_id = $1
        RETURNING *`;

      const result = await pool.query(query, values);

      res.json({ settings: result.rows[0] });
    } catch (error) {
      console.error("Update payroll settings error:", error);
      return next(error);
    }
  }
);

export default router;
