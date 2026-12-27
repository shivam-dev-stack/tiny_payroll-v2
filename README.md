# Tiny Team Payroll SaaS

A MERN-style SaaS app for very small businesses that need one-click monthly payroll with PostgreSQL as the database.

## Features

- Client signup and login
- JWT-protected client workspace
- Add employees with base salary and overtime rate
- Enter monthly paid leave, unpaid absence, overtime, festival bonus, and other bonus/deductions
- Automatically calculate gross salary, deductions, and net salary per employee
- Dashboard summary for monthly payroll cost

## Tech Stack

- React + Vite frontend
- Node.js + Express backend
- PostgreSQL database
- `pg` for database access
- JWT auth with bcrypt password hashing

## Setup

1. Create a PostgreSQL database.
2. Create `server/src/.env` and set your database credentials. `DB_PASSWORD` must be non-empty when the PostgreSQL server uses password authentication. The server also loads a repository-root `.env` if `server/src/.env` is not present.
```
DB_USER=
DB_PASSWORD=
DB_HOST=localhost
DB_PORT=5432
DB_NAME=   
```
3. Run the SQL schema:

```bash
psql "$DATABASE_URL" -f server/src/db/schema.sql
```

4. Install dependencies:

```bash
npm install
```

5. Start both apps:

```bash
npm run dev
```

The API runs on `http://localhost:5000` and the frontend runs on `http://localhost:5173`.
