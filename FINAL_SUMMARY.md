# Tiny Payroll — Final Delivery & Hardening Summary

**Last Updated:** December 27, 2026  
**Status:** MVP Complete, Audit-Hardened, Paginated & Responsive

---

## Architecture Summary

- **Backend (`server/src/`)**: Express + PostgreSQL (`pg`) with JWT authentication, UUID-validated workspace headers, RBAC (`owner`, `admin`, `hr`, `manager`, `employee`), and transaction-local Row-Level Security (`set_config('app.workspace_id', $1, true)`).
- **Frontend (`client/src/`)**: React 19 + Vite 8 + Tailwind CSS 3 + Zustand + Axios + React Hook Form/Zod + `html2pdf.js`.
- **Migrations**: `001_add_multitenant_schema.sql` and `002_harden_rls_policies.sql`, applied transactionally on startup (controllable via `ENABLE_MIGRATIONS_ON_STARTUP`) or via `npm run migrate`.

---

## Features Delivered

### Authentication & Workspaces
- Signup creates user, workspace, `owner` membership, and default `payroll_settings` inside a transaction (with RLS context set).
- Login returns user, workspaces (including `created_at` and `role`), and JWT.
- Workspace selector syncs Zustand store before navigation; `ProtectedLayout` validates membership and gates `<Outlet />` on matching `workspaceId`.
- Fresh error reporting on login/signup failures and safe `localStorage` persistence/restore.
- Startup fails fast if `DB_PASSWORD` or `JWT_SECRET` is missing.

### Employee Management
- Full CRUD with RBAC (`owner`/`admin`/`hr` for mutations) and soft delete.
- Optional `email`/`designation` aligned across frontend and backend; statutory fields captured (PAN, UAN, ESIC ID, bank account, IFSC, DOB, joining date).
- Server-side pagination (`?page=&pageSize=`) and case-insensitive search (`?search=`), debounced on the client (`250ms`).
- Detail page shows statutory details + `leaveBalance` from API and opens the edit modal cleanly (no dead route).

### Payroll Management & Statutory Compliance (FY 2024-25)
- Draft creation/upsert preserves existing `notes`, rejects duplicate `employeeId` entries, computes `financial_year` from `YYYY-MM` without timezone drift, and updates all columns on conflict.
- Inline variable-pay editing in `PayrollForm` (`loss_of_pay_days`, `overtime_hours`, `other_bonus`, `other_deductions`) with live recalculation and full submission to the API.
- `PATCH /api/payroll/runs/:id/items/:itemId` recalculates all derived fields (`basic`, `gross`, `PF`, `ESIC`, `income_tax`, `total_deduction`, `net`) server-side.
- `POST /api/payroll/runs/:id/finalize` blocks already-locked runs (`409`) and empty runs (`400`).
- Server-side pagination on `GET /api/payroll/runs` (`?page=&pageSize=`), backward-compatible when omitted.
- **Exact parity between `server/src/utils.js` and `client/src/utils/payrollCalculations.js`**:
  - **PF**: configurable %, capped ₹1,800/mo, zero at/above threshold (utils default ₹15,000; DB migration `001` column default ₹21,000).
  - **ESIC**: configurable %, honors `esicApplicable`, zero at/above threshold (default ₹21,000).
  - **Income Tax (New Regime FY 2024-25)**: ₹75,000 standard deduction; 0% (0–3L), 5% (3–7L), 10% (7–10L), 15% (10–12L), 20% (12–15L), 30% (>15L); Section 87A rebate (≤ ₹7L taxable → ₹0); marginal relief above ₹7L; surcharge (>₹50L); 4% Health & Education Cess.
  - **Income Tax (Old Regime FY 2024-25)**: ₹50,000 standard deduction; 0% (0–2.5L), 5% (2.5–5L), 20% (5–10L), 30% (>10L); Section 87A rebate (≤ ₹5L taxable → ₹0); surcharge; 4% cess.
  - **Overtime**: flat hourly rate (`overtimeHours * overtimeRate`).
  - **LOP**: clamped to `workingDays` so salaries and statutory deductions never go negative.
  - Safe `??` defaults so explicit `0%` PF/ESIC overrides work.

### Payslips & Export
- `PayslipPDF` modal with real days-in-month pay period, sanitized PDF filename download (`html2pdf.js`), styled popup-blocker-safe print window using DOM `importNode` (no raw HTML injection), and crore-capable `numberToWords()`.
- `PayrollDetailPage` uses `currentWorkspace.name` for both single and bulk PDF exports and aligns table columns on both draft and finalized runs.

### Layout, Sidebar & Settings
- Full-height desktop sidebar (`shrink-0`, `min-h-screen flex flex-col`) plus mobile slide-over drawer toggled from `Navbar`.
- `Navbar` dropdowns close on outside click / Escape and are mutually exclusive.
- `PayrollCreatePage` uses full width (`w-full`) with responsive padding; all list and detail tables wrap in `overflow-x-auto`.
- `SettingsPage` validates inputs client-side, refetches on `workspaceId` change, restricts member removal UI to `owner`/`admin`, and hides delete on the `owner` row.

---

## File Structure

```text
tiny_payroll/
├── server/src/
│   ├── index.js
│   ├── utils.js
│   ├── middleware/auth.js
│   ├── db/
│   │   ├── pool.js
│   │   ├── migrate.js
│   │   ├── fixtures.js
│   │   ├── schema.sql
│   │   └── migrations/
│   │       ├── 001_add_multitenant_schema.sql
│   │       ├── 001_add_multitenant_schema.rollback.sql
│   │       └── 002_harden_rls_policies.sql
│   ├── routes/
│   │   ├── auth.js
│   │   ├── employees.js
│   │   ├── payroll.js
│   │   └── payroll-settings.js
│   ├── __tests__/phase2.test.js
│   └── package.json
├── client/src/
│   ├── api/apiClient.js
│   ├── stores/authStore.js
│   ├── hooks/useAuth.js
│   ├── utils/payrollCalculations.js
│   ├── components/
│   │   ├── ProtectedRoute.jsx
│   │   ├── ProtectedLayout.jsx
│   │   ├── Navbar.jsx
│   │   ├── Sidebar.jsx
│   │   ├── EmployeeForm.jsx
│   │   ├── PayrollForm.jsx
│   │   ├── PayslipPDF.jsx
│   │   └── Pagination.jsx
│   ├── pages/
│   │   ├── LoginPage.jsx
│   │   ├── SignupPage.jsx
│   │   ├── WorkspaceSelectorPage.jsx
│   │   ├── DashboardPage.jsx
│   │   ├── EmployeeListPage.jsx
│   │   ├── EmployeeDetailPage.jsx
│   │   ├── PayrollListPage.jsx
│   │   ├── PayrollCreatePage.jsx
│   │   ├── PayrollDetailPage.jsx
│   │   └── SettingsPage.jsx
│   └── App.jsx
└── *.md
```

---

## Verification Summary

- `node --check` on all backend files: **Passed**
- Payroll calculation & server/client parity assertions: **Passed**
- `cd client && npm run lint`: **Passed (0 errors, 0 warnings)**
- `cd client && npm run build`: **Passed** (non-blocking ~1.14 MB bundle warning from `html2pdf.js`)
- `cd server/src && npm test`: **Requires live PostgreSQL** (not executed in sandbox)

---

## Quick Start

See [START_TESTING_NOW.md](./START_TESTING_NOW.md) or [QUICK_START.md](./QUICK_START.md), and run the QA checklist in [TESTING_GUIDE.md](./TESTING_GUIDE.md).

## Potential Next Enhancements

- Run `server/src/__tests__/phase2.test.js` and full manual QA against live PostgreSQL.
- Add UI for leave requests & daily attendance (Phase 4).
- Add UI for editing draft payroll items on `PayrollDetailPage` and exposing all `payroll_settings` fields (thresholds, `esicApplicable`, gratuity, workspace name).
- Code-split `html2pdf.js` via dynamic `import()` to reduce initial bundle size.
- Add `GET /api/auth/me` session validation on boot.
