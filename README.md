# Tiny Payroll (India Payroll + HRMS SaaS)

A multi-tenant monthly payroll SaaS application for Indian small businesses, built with React, Vite, Tailwind CSS, Express, and PostgreSQL with Row-Level Security (RLS).

## Features

- **Multi-tenant Auth & Workspaces**: Signup (creates workspace + default payroll settings), login, workspace switching, JWT authentication, and RBAC (`owner`, `admin`, `hr`, `manager`, `employee`).
- **Employee Management**: Add, edit, soft-delete, search, and paginate employees with statutory fields (PAN, UAN, ESIC ID, bank account, IFSC, DOB, joining date) and leave balance display on detail pages.
- **Monthly Payroll Runs**: Create draft runs, edit variable pay inline (`lossOfPayDays`, `overtimeHours`, `otherBonus`, `otherDeductions`), recalculate totals automatically on item updates, finalize/lock runs, and paginate payroll history.
- **Indian Statutory Calculations (FY 2024-25)**:
  - **PF**: Configurable %, capped at ₹1,800/month below the configured salary threshold (utils default: ₹15,000; DB migration 001 default: ₹21,000).
  - **ESIC**: Configurable %, toggleable via `esicApplicable`, zero at or above threshold (default: ₹21,000).
  - **Income Tax (TDS)**: New & Old Regimes with FY 2024-25 slabs, Section 87A rebate, New Regime marginal relief above ₹7,00,000 taxable income, surcharge, and 4% Health & Education Cess (monthly TDS = annual tax / 12).
  - **Overtime & LOP**: Flat hourly `overtimeRate × overtimeHours`, and Loss of Pay clamped to `workingDays` so basic/PF/ESIC/net cannot go negative.
- **Payslips**: Preview modal, PDF export (`html2pdf.js`), styled print window (popup-blocker safe, no raw HTML injection), Indian numbering amount-in-words (up to crores), and bulk PDF export from finalized runs.
- **Workspace Settings**: Configure PF %, ESIC %, tax regime, and working days per month; manage workspace team members (add existing users by email, remove non-owner members as `owner`/`admin`).
- **Responsive UI**: Full-height desktop sidebar with `shrink-0`, mobile slide-over drawer, horizontal scroll inside tables, and full-width payroll creation view.

## Tech Stack

- **Frontend**: React 19, Vite 8, Tailwind CSS 3, React Router 6, Zustand, Axios, React Hook Form + Zod, `html2pdf.js`, `lucide-react`, `react-hot-toast`
- **Backend**: Node.js (ES modules), Express 4, PostgreSQL (`pg`), `bcryptjs`, `jsonwebtoken`, `zod`, `cors`, `dotenv`

## Project Structure

```text
tiny_payroll/
├── server/src/
│   ├── index.js                       # Express app, startup validation, optional migrations
│   ├── utils.js                       # Indian payroll calculations (PF, ESIC, Tax, OT, LOP)
│   ├── middleware/auth.js             # JWT auth, UUID workspace check, RBAC
│   ├── db/
│   │   ├── pool.js                    # pg Pool + transaction-local RLS helpers
│   │   ├── migrate.js                 # Transactional migration runner
│   │   ├── fixtures.js                # Test workspace generator
│   │   ├── schema.sql                 # Legacy base schema
│   │   └── migrations/
│   │       ├── 001_add_multitenant_schema.sql
│   │       ├── 001_add_multitenant_schema.rollback.sql
│   │       └── 002_harden_rls_policies.sql
│   ├── routes/
│   │   ├── auth.js                    # Auth, workspace & member endpoints
│   │   ├── employees.js               # Employee CRUD + pagination/search
│   │   ├── payroll.js                 # Payroll runs, item PATCH, finalize + pagination
│   │   └── payroll-settings.js        # Workspace statutory settings
│   ├── __tests__/phase2.test.js       # 6-suite DB & calculation test script
│   └── package.json
├── client/src/
│   ├── api/apiClient.js               # Axios instance (auth + X-Workspace-Id headers)
│   ├── stores/authStore.js            # Zustand auth/workspace store
│   ├── hooks/useAuth.js
│   ├── utils/payrollCalculations.js   # Mirrors server/src/utils.js + date helpers
│   ├── components/                    # Navbar, Sidebar, ProtectedLayout, ProtectedRoute,
│   │                                  # EmployeeForm, PayrollForm, PayslipPDF, Pagination
│   └── pages/                         # Login, Signup, WorkspaceSelector, Dashboard,
│                                      # EmployeeList, EmployeeDetail, PayrollList,
│                                      # PayrollCreate, PayrollDetail, Settings
└── *.md                               # Project documentation
```

## Setup

### 1. Backend

```bash
cd server/src
npm install
```

Create `server/src/.env`:

```env
DB_HOST=localhost
DB_PORT=5432
DB_NAME=tiny_payroll_dev
DB_USER=postgres
DB_PASSWORD=your-password
PORT=3000
NODE_ENV=development
JWT_SECRET=your-strong-secret
CORS_ORIGIN=http://localhost:5173
ENABLE_MIGRATIONS_ON_STARTUP=true
```

> `DB_PASSWORD` and `JWT_SECRET` are required at startup (server exits if missing). Set `ENABLE_MIGRATIONS_ON_STARTUP=false` to skip automatic migrations on boot.

Create the database and start the API:

```bash
createdb tiny_payroll_dev
npm run dev   # or: npm start
```

Migrations (`001_add_multitenant_schema.sql` and `002_harden_rls_policies.sql`) run inside transactions on startup unless disabled. Note: `server/src/index.js` falls back to port `5000` if `PORT` is unset; the sample `.env` above uses `3000`.

### 2. Frontend

```bash
cd client
npm install
```

Create `client/.env`:

```env
VITE_API_URL=http://localhost:3000
```

Start the dev server:

```bash
npm run dev
```

Frontend runs on `http://localhost:5173`.

## API Overview (20 Endpoints)

- **Auth & Workspace (8)**: `POST /api/auth/signup`, `POST /api/auth/login`, `GET /api/auth/me`, `GET /api/auth/workspace`, `PATCH /api/auth/workspace`, `GET /api/auth/workspace/members`, `POST /api/auth/workspace/members`, `DELETE /api/auth/workspace/members/:memberId`
- **Employees (5)**: `GET /api/employees` (`?page=&pageSize=&search=`), `POST /api/employees`, `GET /api/employees/:id`, `PATCH /api/employees/:id`, `DELETE /api/employees/:id`
- **Payroll (5)**: `GET /api/payroll/runs` (`?page=&pageSize=`), `POST /api/payroll/runs`, `GET /api/payroll/runs/:id`, `PATCH /api/payroll/runs/:id/items/:itemId`, `POST /api/payroll/runs/:id/finalize`
- **Settings (2)**: `GET /api/payroll-settings`, `PATCH /api/payroll-settings`

All `/api/employees`, `/api/payroll`, `/api/payroll-settings`, and `/api/auth/workspace*` routes require `Authorization: Bearer <token>` and a valid UUID `X-Workspace-Id` header.

## Scripts

```bash
# Backend (from server/src)
npm run dev       # Start with nodemon
npm start         # Start with node
npm run migrate   # Run pending SQL migrations
npm test          # Run phase2.test.js (requires live PostgreSQL)

# Frontend (from client)
npm run dev       # Vite dev server
npm run lint      # ESLint check
npm run build     # Production build
npm run preview   # Preview production build
```

## Documentation

- [QUICK_START.md](./QUICK_START.md) — Local setup from zero
- [START_TESTING_NOW.md](./START_TESTING_NOW.md) — Minimal copy/paste startup
- [TESTING_GUIDE.md](./TESTING_GUIDE.md) — End-to-end QA checklist
- [PROJECT_STATUS.md](./PROJECT_STATUS.md) — Current implementation status & known gaps
- [FINAL_SUMMARY.md](./FINAL_SUMMARY.md) — Delivery summary & recent hardening notes
- [SESSION_SUMMARY.md](./SESSION_SUMMARY.md) — Audit fixes & UI/pagination update log
- [client/README.md](./client/README.md) — Frontend-specific notes
