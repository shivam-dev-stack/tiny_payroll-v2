# India Payroll + HRMS SaaS — PROJECT STATUS

**Last Updated:** December 27, 2026  
**Overall Status:** MVP Complete + Security/Audit Hardened | Sidebar & Pagination Complete  
**Next:** Live PostgreSQL QA run → Deployment / Phase 4 (if needed)

---

## Overall Progress

```text
Phase 1: Planning & Architecture     ✅ COMPLETE
Phase 2: Backend Development         ✅ COMPLETE
Phase 3: Frontend Development        ✅ COMPLETE
Audit Fixes (Security, Math, UX)     ✅ COMPLETE
Sidebar, Mobile Drawer & Pagination  ✅ COMPLETE
Phase 4: Leave/Attendance UI         ⏳ NOT STARTED (DB tables + GET leaveBalance ready)
Phase 5: Exports & Filing            ⏳ NOT STARTED
```

---

## What's Complete

### Backend (`server/src/`)
- **Multi-tenant schema & migrations**:
  - `001_add_multitenant_schema.sql` (9 tables, 8 RLS policies, 13 indexes)
  - `002_harden_rls_policies.sql` (recreates policies with `current_setting('app.workspace_id', true)::uuid`)
  - Transactional migration runner (`migrate.js`) that rethrows errors instead of exiting inside library code
  - Optional startup execution via `ENABLE_MIGRATIONS_ON_STARTUP` (default enabled unless set to `"false"`)
- **Security & RLS hardening**:
  - Parameterized transaction-local `set_config('app.workspace_id', $1, true)` via `withWorkspaceTransaction()` and `queryWithContext()`
  - UUID validation on `X-Workspace-Id` and all `:id`, `:memberId`, `:itemId` route params
  - `JWT_SECRET` required on startup
  - Workspace-scoped `DELETE /api/auth/workspace/members/:memberId` (fixes cross-tenant IDOR)
  - `requireRole("owner", "admin", "hr")` enforced on employee `POST`/`PATCH`/`DELETE`
  - Zod validation on `PATCH /api/auth/workspace`
  - Removed duplicate `requireAuth`/`requireWorkspace` middleware on `payroll-settings.js`
- **API Endpoints (20 active routes)**:
  - Auth & Workspace (8): signup, login, me, workspace GET/PATCH, members GET/POST/DELETE
  - Employees (5): list (supports `?page=&pageSize=&search=`), create, detail (+ `leaveBalance`), update, soft-delete
  - Payroll (5): list runs (supports `?page=&pageSize=`), create/upsert draft run, detail, `PATCH` item with full recalculation, finalize (blocks already-locked & empty runs)
  - Settings (2): GET/PATCH payroll settings (returns 404 if missing)
- **Statutory Calculations (`server/src/utils.js`)**:
  - FY 2024-25 New Regime slabs (0% / 5% / 10% / 15% / 20% / 30%) with ₹75k standard deduction, Section 87A rebate (≤ ₹7L taxable), marginal relief above ₹7L, surcharge, and 4% Health & Education Cess
  - Old Regime slabs (0% / 5% / 20% / 30%) with ₹50k standard deduction, Section 87A rebate (≤ ₹5L taxable), surcharge, and 4% cess
  - PF default 12%, capped ₹1,800/mo, zero at/above threshold (utils default ₹15,000; DB migration `001` column default is ₹21,000)
  - ESIC default 0.75%, honors `esicApplicable`, zero at/above threshold (default ₹21,000)
  - Flat hourly overtime (`overtimeHours * overtimeRate`)
  - Safe nullish defaults (`??`) so explicit `0%` works
  - Clamped LOP so basic salary, PF, ESIC, and net cannot become negative
  - Financial year computed from `YYYY-MM` string without UTC/local `Date` drift

### Frontend (`client/src/`)
- **State & Auth**:
  - Zustand store (`authStore.js`) prevents storing `"undefined"` in `localStorage`, validates restored workspace ID, clears `error`/`isLoading` on logout
  - `apiClient.js` defaults to `http://localhost:5000` (matching `authStore.js`) and skips hard redirect on login/signup `401`
  - Fixed stale closure error toasts in `LoginPage` and `SignupPage`
  - `WorkspaceSelectorPage` now calls `switchWorkspace()` before navigating and hides missing `created_at`
  - `ProtectedLayout` validates workspace membership, syncs URL workspace IDs, gates `<Outlet />` until store matches route param
  - Catch-all `*` route redirects to `/workspaces`
- **Layout & Navigation**:
  - Full-height desktop sidebar (`min-h-screen flex flex-col`, `flex flex-1 min-w-0`, `shrink-0`) and mobile slide-over drawer toggled from `Navbar`
  - `Sidebar` uses `useLocation()` with nested-route active highlighting
  - `Navbar` dropdowns are mutually exclusive and close on outside click / Escape
  - `PayrollCreatePage` uses full width (`w-full`) instead of `max-w-4xl`
  - Horizontal scroll (`overflow-x-auto`) on `EmployeeListPage`, `PayrollListPage`, `PayrollDetailPage`, and `PayrollForm` tables
- **Pagination**:
  - Reusable `Pagination.jsx` component (`Showing X–Y of Z`, rows selector `10`/`20`/`50`, Prev/Next)
  - Server-side pagination + debounced search (`250ms`) on `EmployeeListPage`
  - Server-side pagination on `PayrollListPage`
- **Employees & Payroll UX**:
  - `EmployeeForm`: stabilized `onCancel` ref (no refetch loop), optional `email`/`designation` aligned with backend
  - `EmployeeListPage`: links names to `EmployeeDetailPage`, steps back a page when deleting last item on page > 1
  - `EmployeeDetailPage`: opens `EmployeeForm` modal for editing (no broken `/edit` route), renders `leaveBalance`
  - `PayrollForm`: edits actual variable-pay fields (`loss_of_pay_days`, `overtime_hours`, `other_bonus`, `other_deductions`), recalculates live using `calculatePayroll()`, submits all edits, preserves edits across month changes
  - `PayrollDetailPage`: fixed `Actions` column alignment on finalized runs, uses `currentWorkspace.name`, checks boolean `locked`, maps bonus/other deductions
  - `PayslipPDF`: safe DOM `importNode` print flow with copied stylesheets and popup-blocker guard, real days in month, sanitized filenames, crore-capable `numberToWords()` (handles negative values too)
  - `SettingsPage`: `[workspaceId]` refetch, client-side validation, remove-member button restricted to `owner`/`admin` and hidden on `owner` row
  - `DashboardPage` & list pages: `[workspaceId]` refetch deps, `parseLocalMonthDate()` timezone fix, dashboard error toast
  - Exact calculation parity with `server/src/utils.js`

### Cleanup
- Removed unused files: `client/src/api/client.js`, `client/src/pages/AuthPage.jsx`, `client/src/pages/Dashboard.jsx`, `client/src/components/PayrollTable.jsx`, and `server/src/package.json.tmp`
- Removed duplicate viewport `<meta>` tag in `client/index.html`
- Fixed `"main": "index.js"` in `server/src/package.json`

---

## Verification Status

| Check | Result |
|---|---|
| `node --check` on all backend files | ✅ Passed |
| Calculation & server/client parity assertions | ✅ Passed |
| `cd client && npm run lint` | ✅ Passed (0 errors, 0 warnings) |
| `cd client && npm run build` | ✅ Passed (non-blocking ~1.14 MB chunk warning from `html2pdf.js`) |
| `server/src/__tests__/phase2.test.js` | ⏳ Not run in this environment (requires live PostgreSQL) |

---

## Known Limitations / Backlog

- No UI yet for creating/approving leave requests or marking daily attendance (tables exist in DB; `GET /api/employees/:id` returns `leaveBalance`).
- No inline edit UI on `PayrollDetailPage` for draft runs (API `PATCH /api/payroll/runs/:id/items/:itemId` is implemented and recalculates totals).
- `SettingsPage` only exposes PF %, ESIC %, tax regime, and working days (backend also supports thresholds, `esicApplicable`, overtime multiplier, gratuity, and workspace name/businessName).
- `001_add_multitenant_schema.sql` still sets `pf_threshold_salary` column default to `21000` (whereas utils default is `15000`); adjust per workspace via `PATCH /api/payroll-settings` or add a migration if you want the DB default changed to `15000`.
- `authStore.restoreFromStorage()` does not yet call `GET /api/auth/me` on app boot to refresh revoked tokens or updated workspace roles.
- Team member "invite" adds existing signed-up users immediately (no email invite flow yet).
- No PDF bundle code-splitting yet (`html2pdf.js` triggers Vite chunk-size warning).
- No bank NEFT/PF/TDS statutory filing exports yet.
