# React + Vite Frontend (`client/`)

Frontend for **Tiny Payroll** — a multi-tenant Indian payroll and HRMS workspace.

## Stack

- React 19 + Vite 8
- Tailwind CSS 3
- React Router 6
- Zustand (`src/stores/authStore.js`)
- Axios (`src/api/apiClient.js`) with `Authorization` and `X-Workspace-Id` interceptors
- React Hook Form + Zod validation
- `html2pdf.js` for payslip PDF downloads
- `lucide-react` icons & `react-hot-toast` notifications

## Setup

Create `client/.env`:

```env
VITE_API_URL=http://localhost:3000
```

> Defaults to `http://localhost:5000` in both `apiClient.js` and `authStore.js` when `VITE_API_URL` is unset.

```bash
npm install
npm run dev
```

## Scripts

- `npm run dev` — Start Vite dev server (`http://localhost:5173`)
- `npm run lint` — Run ESLint (passes with 0 errors / 0 warnings)
- `npm run build` — Build production bundle to `dist/` (note: non-blocking ~1.14 MB chunk warning due to `html2pdf.js`)
- `npm run preview` — Preview built `dist/` bundle

## Key Structure

- `src/pages/`: `LoginPage`, `SignupPage`, `WorkspaceSelectorPage`, `DashboardPage`, `EmployeeListPage`, `EmployeeDetailPage`, `PayrollListPage`, `PayrollCreatePage`, `PayrollDetailPage`, `SettingsPage`
- `src/components/`: `ProtectedRoute`, `ProtectedLayout`, `Navbar`, `Sidebar` (desktop + mobile drawer), `EmployeeForm`, `PayrollForm`, `PayslipPDF`, `Pagination`
- `src/utils/payrollCalculations.js`: Client-side mirror of `server/src/utils.js` (FY 2024-25 tax slabs, Section 87A rebate, marginal relief, surcharge, 4% cess, PF/ESIC, flat-rate OT, clamped LOP) plus `parseLocalMonthDate()`
- `src/App.jsx`: Route definitions including catch-all `*` redirect to `/workspaces`

Legacy unused files (`api/client.js`, `pages/AuthPage.jsx`, `pages/Dashboard.jsx`, `components/PayrollTable.jsx`) have been removed.
