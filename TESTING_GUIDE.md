# Complete Testing Guide

**Last Updated:** December 27, 2026  
**Prerequisites:** Node.js 18+, PostgreSQL 13+

---

## Part 1: Backend Setup & Tests

```bash
cd server/src
npm install

cat > .env << 'ENV'
DB_HOST=localhost
DB_PORT=5432
DB_NAME=tiny_payroll_dev
DB_USER=postgres
DB_PASSWORD=postgres

PORT=3000
NODE_ENV=development
JWT_SECRET=your-super-secret-jwt-key-change-in-production
CORS_ORIGIN=http://localhost:5173
ENABLE_MIGRATIONS_ON_STARTUP=true
ENV

createdb tiny_payroll_dev
npm start
```

Startup runs `001_add_multitenant_schema.sql` and `002_harden_rls_policies.sql` inside transactions (unless `ENABLE_MIGRATIONS_ON_STARTUP=false`). Both `DB_PASSWORD` and `JWT_SECRET` are required.

Run the backend test suite (requires live PostgreSQL):

```bash
npm test
```

`server/src/__tests__/phase2.test.js` runs 6 suites:
1. Database schema creation
2. Multi-tenant workspace creation
3. RLS workspace isolation (via `queryWithContext`)
4. Indian payroll calculations (high, low, boundary)
5. Deduction formula precision (PF, ESIC, FY 2024-25 tax incl. 87A rebate)
6. Workspace payroll settings read/update (`Number(updated.pf_percentage) === 10`)

---

## Part 2: Frontend Setup & Checks

```bash
cd client
npm install

cat > .env << 'ENV'
VITE_API_URL=http://localhost:3000
ENV

npm run lint    # Expected: 0 errors, 0 warnings
npm run build   # Expected: builds dist/ (non-blocking html2pdf.js chunk warning)
npm run dev     # Starts on http://localhost:5173
```

---

## Part 3: End-to-End Manual Testing

### 1. Authentication & Workspace Switching
- Open `http://localhost:5173` → redirected to `/login`.
- Submit invalid credentials → verify the actual backend error appears in toast (not stale/generic message).
- Sign up with email, password (8+ chars), full name, workspace name → verify workspace selector loads without `"Invalid Date"`.
- Click a workspace (and if multiple exist, switch between them via both `WorkspaceSelectorPage` and `Navbar` dropdown) → verify pages refetch data for the active workspace.
- Verify `Navbar` dropdowns are mutually exclusive and close on outside click / Escape.
- Visit an unknown route (e.g. `/nope`) → redirected to `/workspaces`.

### 2. Employees (CRUD, Search, Pagination, RBAC)
- Navigate to Employees → add employee (verify `email` and `designation` are optional).
- Add >10 employees → verify `Pagination` shows `Showing 1–10 of N`, rows selector (`10`, `20`, `50`), Prev/Next buttons.
- Search by name, email, or designation → verify debounced server-side search resets to page `1`.
- Click an employee name → opens `EmployeeDetailPage`, shows statutory fields & `leaveBalance`.
- Click **Edit Employee** on the detail page → opens `EmployeeForm` modal directly (no refetch loop), updates persist.
- Delete the last employee on page 2 → verify view steps back to page 1.
- As a non-`owner`/`admin`/`hr` role (`employee`/`manager`), verify `POST`/`PATCH`/`DELETE /api/employees` returns `403`.

### 3. Payroll Runs (Variable Pay, Math, Pagination, Finalize)
- Open **New Payroll Run** → verify container uses full width next to the sidebar.
- Confirm month defaults to local `YYYY-MM` and changing month does not erase edited rows.
- Edit an employee row (`LOP Days`, `OT Hrs`, `Other Bonus`, `Other Deductions`) → Save → verify live recalculation:
  - Overtime = `overtimeHours × overtimeRate` (flat ₹/hr).
  - Explicit `0%` PF or ESIC deducts `₹0`.
  - LOP > `workingDays` clamps basic/PF/ESIC/net at `₹0`.
  - New Regime FY 2024-25 tax returns `₹0` for gross annual ≤ ₹7,75,000 (87A rebate) and includes 4% cess above that.
- Submit run → verify all edited variable-pay fields persist on `PayrollDetailPage`.
- Verify `PATCH /api/payroll/runs/:id/items/:itemId` recalculates `gross_salary`, `pf_deduction`, `esic_deduction`, `income_tax`, `total_deduction`, and `net_salary`.
- Try submitting duplicate `employeeId` items → returns `400`.
- Click **Finalize Payroll** → status locks (`locked: true`), table `Actions` column stays aligned, re-finalizing returns `409`, editing items returns `409`.
- Create >10 payroll runs → verify pagination controls on `PayrollListPage`.

### 4. Payslips (Modal, Download, Print, Bulk Export)
- Click **View** on any payroll item → verify `PayslipPDF` shows workspace name (not `"Your Company"`), correct pay period days (28/29/30/31), bonuses, other deductions, and amount in words (including large amounts / crores).
- Click **Download** → saves `Payslip_<sanitized_name>_<month>_<year>.pdf`.
- Click **Print** → opens styled print preview window (handles popup blockers gracefully).
- On a finalized run, click **Export Payslips** → downloads multi-page PDF with workspace name.

### 5. Settings & Team Members
- **Payroll Rules tab**: test validation (`workingDays` 1–31, PF/ESIC % 0–100), save settings, refresh to verify persistence.
- **Team Members tab**: add an existing signed-up user by email, verify toast says member added.
- Verify delete icon appears only for `owner`/`admin` and never on the `owner` row.
- Verify `DELETE /api/auth/workspace/members/:memberId` rejects a `memberId` belonging to another workspace (`404`).

### 6. Responsive Layout & Sidebar
- Desktop (`1440px+`): dark sidebar stays fixed width (`w-64`, never shrinks) and stretches full viewport height on short pages; wide tables scroll inside `overflow-x-auto`.
- Tablet/Mobile (`390×844` and `768×1024`): desktop sidebar hides, hamburger button appears in `Navbar`, drawer opens/closes via backdrop, `X`, or navigation; Employee and Payroll tables scroll horizontally without clipping `Actions`.

---

## Part 4: Troubleshooting

- **`JWT_SECRET is missing or empty`**: Set `JWT_SECRET` in `server/src/.env`.
- **`DB_PASSWORD is missing or empty`**: Set `DB_PASSWORD` in `server/src/.env`.
- **`connect ECONNREFUSED 127.0.0.1:5432`**: Start PostgreSQL (`sudo service postgresql start` or `brew services start postgresql`).
- **Frontend Network Error**: Confirm backend port matches `VITE_API_URL` in `client/.env` and `CORS_ORIGIN` in `server/src/.env` matches `http://localhost:5173`.
- **Unrecognized configuration parameter `app.workspace_id`**: Ensure migration `002_harden_rls_policies.sql` has been applied (`npm run migrate` from `server/src`).
