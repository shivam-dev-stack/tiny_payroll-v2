-- ============================================================================
-- MIGRATION 001: Add Multi-Tenancy, Leave, Attendance, and Indian Payroll
-- ============================================================================

-- Rename clients to users (keep old table for now, will migrate data)
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  full_name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Create workspaces (tenants)
CREATE TABLE IF NOT EXISTS workspaces (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  business_name TEXT,
  industry TEXT,
  logo_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Track workspace membership and roles
CREATE TABLE IF NOT EXISTS workspace_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('owner', 'admin', 'hr', 'manager', 'employee')),
  invited_by UUID REFERENCES users(id),
  joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(workspace_id, user_id)
);

-- Drop and recreate employees with workspace_id and statutory fields
DROP TABLE IF EXISTS payroll_items CASCADE;
DROP TABLE IF EXISTS payroll_runs CASCADE;
DROP TABLE IF EXISTS employees CASCADE;

CREATE TABLE IF NOT EXISTS employees (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  email TEXT,
  designation TEXT,
  base_salary NUMERIC(12, 2) NOT NULL CHECK (base_salary >= 0),
  overtime_rate NUMERIC(12, 2) NOT NULL CHECK (overtime_rate >= 0),
  dob DATE,
  joining_date DATE NOT NULL DEFAULT CURRENT_DATE,
  pan TEXT,
  uan TEXT,
  esic_id TEXT,
  bank_account TEXT,
  ifsc TEXT,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(workspace_id, email)
);

CREATE INDEX idx_employees_workspace ON employees(workspace_id);

-- Leave types per workspace
CREATE TABLE IF NOT EXISTS leave_types (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  max_days_per_year NUMERIC(6, 2) NOT NULL DEFAULT 0,
  is_paid BOOLEAN NOT NULL DEFAULT TRUE,
  description TEXT,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(workspace_id, name)
);

CREATE INDEX idx_leave_types_workspace ON leave_types(workspace_id);

-- Leave requests (employee → manager → approved)
CREATE TABLE IF NOT EXISTS leave_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
  leave_type_id UUID NOT NULL REFERENCES leave_types(id) ON DELETE RESTRICT,
  from_date DATE NOT NULL,
  to_date DATE NOT NULL,
  days_requested NUMERIC(6, 2) NOT NULL,
  reason TEXT,
  status TEXT NOT NULL CHECK (status IN ('pending', 'approved', 'rejected', 'cancelled')) DEFAULT 'pending',
  approver_id UUID REFERENCES users(id),
  approved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(workspace_id, employee_id, from_date, to_date)
);

CREATE INDEX idx_leave_requests_workspace ON leave_requests(workspace_id);
CREATE INDEX idx_leave_requests_employee ON leave_requests(employee_id);
CREATE INDEX idx_leave_requests_status ON leave_requests(status);

-- Daily attendance records
CREATE TABLE IF NOT EXISTS attendance_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
  attendance_date DATE NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('present', 'absent', 'half_day', 'leave', 'holiday', 'weekend')) DEFAULT 'present',
  hours_worked NUMERIC(5, 2) DEFAULT 8,
  remarks TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(workspace_id, employee_id, attendance_date)
);

CREATE INDEX idx_attendance_workspace ON attendance_records(workspace_id);
CREATE INDEX idx_attendance_employee ON attendance_records(employee_id);
CREATE INDEX idx_attendance_date ON attendance_records(attendance_date);

-- Payroll settings per workspace (Indian statutory rules)
CREATE TABLE IF NOT EXISTS payroll_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE UNIQUE,
  working_days_per_month NUMERIC(6, 2) NOT NULL DEFAULT 26,
  overtime_multiplier NUMERIC(4, 2) NOT NULL DEFAULT 1.5,
  pf_percentage NUMERIC(5, 2) NOT NULL DEFAULT 12,
  pf_threshold_salary NUMERIC(12, 2) NOT NULL DEFAULT 21000,
  esic_percentage NUMERIC(5, 2) NOT NULL DEFAULT 0.75,
  esic_threshold_salary NUMERIC(12, 2) NOT NULL DEFAULT 21000,
  esic_applicable BOOLEAN NOT NULL DEFAULT TRUE,
  gratuity_eligible BOOLEAN NOT NULL DEFAULT TRUE,
  gratuity_vesting_years NUMERIC(4, 2) NOT NULL DEFAULT 5,
  tax_regime TEXT NOT NULL CHECK (tax_regime IN ('old', 'new')) DEFAULT 'new',
  financial_year_start_month INTEGER NOT NULL DEFAULT 4,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_payroll_settings_workspace ON payroll_settings(workspace_id);

-- Payroll runs (immutable once finalized)
CREATE TABLE IF NOT EXISTS payroll_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  payroll_month DATE NOT NULL,
  financial_year TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('draft', 'finalized')) DEFAULT 'draft',
  notes TEXT,
  locked BOOLEAN NOT NULL DEFAULT FALSE,
  finalized_at TIMESTAMPTZ,
  approved_by UUID REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(workspace_id, payroll_month)
);

CREATE INDEX idx_payroll_runs_workspace ON payroll_runs(workspace_id);
CREATE INDEX idx_payroll_runs_status ON payroll_runs(status);

-- Payroll items (per employee per run)
CREATE TABLE IF NOT EXISTS payroll_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  payroll_run_id UUID NOT NULL REFERENCES payroll_runs(id) ON DELETE CASCADE,
  employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
  working_days NUMERIC(6, 2) NOT NULL DEFAULT 26,
  paid_leave_days NUMERIC(6, 2) NOT NULL DEFAULT 0,
  unpaid_absence_days NUMERIC(6, 2) NOT NULL DEFAULT 0,
  loss_of_pay_days NUMERIC(6, 2) NOT NULL DEFAULT 0,
  overtime_hours NUMERIC(8, 2) NOT NULL DEFAULT 0,
  festival_bonus NUMERIC(12, 2) NOT NULL DEFAULT 0,
  other_bonus NUMERIC(12, 2) NOT NULL DEFAULT 0,
  other_deductions NUMERIC(12, 2) NOT NULL DEFAULT 0,
  base_salary NUMERIC(12, 2) NOT NULL,
  overtime_rate NUMERIC(12, 2) NOT NULL,
  basic_salary NUMERIC(12, 2) NOT NULL,
  dearness_allowance NUMERIC(12, 2) NOT NULL DEFAULT 0,
  house_rent_allowance NUMERIC(12, 2) NOT NULL DEFAULT 0,
  gross_salary NUMERIC(12, 2) NOT NULL,
  pf_deduction NUMERIC(12, 2) NOT NULL DEFAULT 0,
  esic_deduction NUMERIC(12, 2) NOT NULL DEFAULT 0,
  income_tax NUMERIC(12, 2) NOT NULL DEFAULT 0,
  other_tax NUMERIC(12, 2) NOT NULL DEFAULT 0,
  total_deduction NUMERIC(12, 2) NOT NULL,
  net_salary NUMERIC(12, 2) NOT NULL,
  payment_status TEXT NOT NULL CHECK (payment_status IN ('pending', 'processed', 'failed')) DEFAULT 'pending',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(payroll_run_id, employee_id)
);

CREATE INDEX idx_payroll_items_payroll_run ON payroll_items(payroll_run_id);
CREATE INDEX idx_payroll_items_employee ON payroll_items(employee_id);

-- Audit log for compliance and debugging
CREATE TABLE IF NOT EXISTS audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  user_id UUID REFERENCES users(id),
  entity_type TEXT NOT NULL,
  entity_id UUID NOT NULL,
  action TEXT NOT NULL CHECK (action IN ('create', 'update', 'delete', 'finalize')),
  changes JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_audit_logs_workspace ON audit_logs(workspace_id);
CREATE INDEX idx_audit_logs_entity ON audit_logs(entity_type, entity_id);

-- ============================================================================
-- ROW-LEVEL SECURITY (RLS) POLICIES
-- ============================================================================

-- Enable RLS
ALTER TABLE employees ENABLE ROW LEVEL SECURITY;
ALTER TABLE leave_types ENABLE ROW LEVEL SECURITY;
ALTER TABLE leave_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE attendance_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE payroll_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE payroll_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE payroll_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;

-- Policy: Only access data from your workspace
CREATE POLICY workspace_isolation_employees ON employees
  USING (workspace_id = current_setting('app.workspace_id')::uuid);

CREATE POLICY workspace_isolation_leave_types ON leave_types
  USING (workspace_id = current_setting('app.workspace_id')::uuid);

CREATE POLICY workspace_isolation_leave_requests ON leave_requests
  USING (workspace_id = current_setting('app.workspace_id')::uuid);

CREATE POLICY workspace_isolation_attendance ON attendance_records
  USING (workspace_id = current_setting('app.workspace_id')::uuid);

CREATE POLICY workspace_isolation_payroll_settings ON payroll_settings
  USING (workspace_id = current_setting('app.workspace_id')::uuid);

CREATE POLICY workspace_isolation_payroll_runs ON payroll_runs
  USING (workspace_id = current_setting('app.workspace_id')::uuid);

CREATE POLICY workspace_isolation_payroll_items ON payroll_items
  USING (
    payroll_run_id IN (
      SELECT id FROM payroll_runs 
      WHERE workspace_id = current_setting('app.workspace_id')::uuid
    )
  );

CREATE POLICY workspace_isolation_audit_logs ON audit_logs
  USING (workspace_id = current_setting('app.workspace_id')::uuid);

-- ============================================================================
-- COPY DATA FROM OLD SCHEMA (backward compatibility)
-- ============================================================================

DO $migration$
BEGIN
  IF to_regclass('clients') IS NOT NULL THEN
    INSERT INTO users (id, email, full_name, password_hash, created_at)
    SELECT id, email, owner_name, password_hash, created_at
    FROM clients
    ON CONFLICT DO NOTHING;

    INSERT INTO workspaces (owner_id, name, business_name, created_at)
    SELECT id, business_name, business_name, created_at
    FROM clients
    ON CONFLICT DO NOTHING;

    INSERT INTO workspace_members (workspace_id, user_id, role)
    SELECT w.id, c.id, 'owner'
    FROM workspaces w
    JOIN clients c ON w.owner_id = c.id
    ON CONFLICT DO NOTHING;
  END IF;
END
$migration$;

-- ============================================================================
-- GRANTS (for least privilege)
-- ============================================================================

GRANT SELECT, INSERT, UPDATE ON employees TO postgres;
GRANT SELECT, INSERT, UPDATE ON leave_types TO postgres;
GRANT SELECT, INSERT, UPDATE ON leave_requests TO postgres;
GRANT SELECT, INSERT, UPDATE ON attendance_records TO postgres;
GRANT SELECT, UPDATE ON payroll_settings TO postgres;
GRANT SELECT, INSERT, UPDATE ON payroll_runs TO postgres;
GRANT SELECT, INSERT, UPDATE ON payroll_items TO postgres;
GRANT INSERT ON audit_logs TO postgres;

-- ============================================================================
-- INDEXES FOR PERFORMANCE
-- ============================================================================

CREATE INDEX idx_workspaces_owner ON workspaces(owner_id);
CREATE INDEX idx_workspace_members_workspace ON workspace_members(workspace_id);
CREATE INDEX idx_workspace_members_user ON workspace_members(user_id);
