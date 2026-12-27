# Start Testing Now — Copy/Paste Commands

Run from the repository root (`tiny_payroll/`). Prerequisites: Node.js 18+ and PostgreSQL running.

---

## Terminal 1: Backend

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
JWT_SECRET=dev-secret-change-in-production
CORS_ORIGIN=http://localhost:5173
ENABLE_MIGRATIONS_ON_STARTUP=true
ENV

createdb tiny_payroll_dev 2>/dev/null || echo "DB already exists"
npm start
```

Expected output:

```text
Running database migrations...
✓ Migrations complete
✓ Payroll API running on http://localhost:3000
```

---

## Terminal 2: Frontend

```bash
cd client
npm install

cat > .env << 'ENV'
VITE_API_URL=http://localhost:3000
ENV

npm run dev
```

Expected output: `Local: http://localhost:5173/`

---

## Terminal 3: Quick Checks

```bash
# API health check
curl http://localhost:3000/api/health

# Backend DB & calculation suite (requires PostgreSQL)
cd server/src && npm test

# Frontend lint & build
cd client && npm run lint && npm run build
```

Then open `http://localhost:5173` → Sign up → Add employees → Create payroll → Preview/Download payslip.

---

## What Works Now

- Signup, login, workspace switching (with proper `switchWorkspace` state sync)
- Employee CRUD with RBAC, optional email/designation, search, pagination, and detail page edit modal + leave balance
- Payroll run creation with inline variable-pay edits (LOP days, OT hours, bonus, other deductions) and FY 2024-25 tax/PF/ESIC calculations
- Item recalculation on `PATCH /api/payroll/runs/:id/items/:itemId` and finalize locking
- Payslip preview modal, PDF download, styled safe print window, and bulk export
- Responsive sidebar (full-height desktop + mobile slide-over drawer) and full-width payroll create form
- Workspace settings and role-aware team member management

For complete QA coverage, see [TESTING_GUIDE.md](./TESTING_GUIDE.md).
