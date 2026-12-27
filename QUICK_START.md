# Quick Start Guide

**Goal:** Run the backend and frontend locally using the existing repository structure.  
**Prerequisites:** Node.js 18+, PostgreSQL 13+

---

## Step 1: Backend Setup (`server/src`)

`server/src/package.json` is already present in the repository.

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
JWT_SECRET=your-super-secret-jwt-key-change-in-production
CORS_ORIGIN=http://localhost:5173
ENABLE_MIGRATIONS_ON_STARTUP=true
```

Notes:
- Both `DB_PASSWORD` and `JWT_SECRET` must be non-empty; the server exits on startup if either is missing.
- `server/src/index.js` defaults `PORT` to `5000` if omitted. Match `VITE_API_URL` in `client/.env` to whichever port you use.
- Set `ENABLE_MIGRATIONS_ON_STARTUP=false` if you prefer running migrations separately via `npm run migrate`.

Create the database and start the server:

```bash
createdb tiny_payroll_dev
npm run dev    # or: npm start
```

Startup automatically runs pending SQL migrations (`001_add_multitenant_schema.sql` and `002_harden_rls_policies.sql`) inside transactions.

---

## Step 2: Frontend Setup (`client`)

```bash
cd client
npm install
```

Create `client/.env`:

```env
VITE_API_URL=http://localhost:3000
```

Start the Vite dev server:

```bash
npm run dev
```

---

## Step 3: Verify

1. Health check: `GET http://localhost:3000/api/health` → `{ "ok": true }`.
2. Open `http://localhost:5173` → Sign up to create a user and workspace.
3. Add employees (search & pagination active on the Employees page).
4. Create a payroll run (edit variable pay inline: LOP days, OT hours, bonus, other deductions).
5. Preview, download PDF, or print a payslip, then finalize the run.
6. Optional checks:
   - Backend DB tests (from `server/src`, requires running PostgreSQL): `npm test`
   - Frontend lint & build (from `client`): `npm run lint && npm run build`

For full manual QA steps, see [TESTING_GUIDE.md](./TESTING_GUIDE.md).
