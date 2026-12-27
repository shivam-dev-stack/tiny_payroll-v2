-- ============================================================================
-- MIGRATION 002: Harden RLS Policies with missing_ok = true
-- ============================================================================
-- Prevents errors when a pooled connection does not have app.workspace_id set.

DROP POLICY IF EXISTS workspace_isolation_employees ON employees;
CREATE POLICY workspace_isolation_employees ON employees
  USING (workspace_id = current_setting('app.workspace_id', true)::uuid);

DROP POLICY IF EXISTS workspace_isolation_leave_types ON leave_types;
CREATE POLICY workspace_isolation_leave_types ON leave_types
  USING (workspace_id = current_setting('app.workspace_id', true)::uuid);

DROP POLICY IF EXISTS workspace_isolation_leave_requests ON leave_requests;
CREATE POLICY workspace_isolation_leave_requests ON leave_requests
  USING (workspace_id = current_setting('app.workspace_id', true)::uuid);

DROP POLICY IF EXISTS workspace_isolation_attendance ON attendance_records;
CREATE POLICY workspace_isolation_attendance ON attendance_records
  USING (workspace_id = current_setting('app.workspace_id', true)::uuid);

DROP POLICY IF EXISTS workspace_isolation_payroll_settings ON payroll_settings;
CREATE POLICY workspace_isolation_payroll_settings ON payroll_settings
  USING (workspace_id = current_setting('app.workspace_id', true)::uuid);

DROP POLICY IF EXISTS workspace_isolation_payroll_runs ON payroll_runs;
CREATE POLICY workspace_isolation_payroll_runs ON payroll_runs
  USING (workspace_id = current_setting('app.workspace_id', true)::uuid);

DROP POLICY IF EXISTS workspace_isolation_payroll_items ON payroll_items;
CREATE POLICY workspace_isolation_payroll_items ON payroll_items
  USING (
    payroll_run_id IN (
      SELECT id FROM payroll_runs
      WHERE workspace_id = current_setting('app.workspace_id', true)::uuid
    )
  );

DROP POLICY IF EXISTS workspace_isolation_audit_logs ON audit_logs;
CREATE POLICY workspace_isolation_audit_logs ON audit_logs
  USING (workspace_id = current_setting('app.workspace_id', true)::uuid);
