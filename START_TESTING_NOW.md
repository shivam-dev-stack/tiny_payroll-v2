# 🚀 START TESTING NOW — Copy/Paste Commands

**Goal:** Get running in < 5 minutes

---

## TERMINAL 1: Backend

```bash
cd /tmp/tiny_payroll/server

# Setup (first time only)
cat > package.json << 'PKG'
{"name":"tiny-payroll-server","version":"1.0.0","type":"module","scripts":{"start":"node src/index.js"},"dependencies":{"express":"^4.18.2","pg":"^8.10.0","bcryptjs":"^2.4.3","jsonwebtoken":"^9.1.0","dotenv":"^16.3.1","cors":"^2.8.5"}}
PKG

cat > .env << 'ENV'
DB_HOST=localhost
DB_PORT=5432
DB_NAME=tiny_payroll_dev
DB_USER=postgres
DB_PASSWORD=postgres
PORT=3000
NODE_ENV=development
JWT_SECRET=secret-key
CORS_ORIGIN=http://localhost:5173
ENV

npm install
createdb tiny_payroll_dev 2>/dev/null || echo "DB exists"
npm start
```

**You should see:** `✅ Server listening on http://localhost:3000`

---

## TERMINAL 2: Frontend

```bash
cd /tmp/tiny_payroll/client

cat > .env.local << 'ENV'
VITE_API_URL=http://localhost:3000
ENV

npm install
npm run dev
```

**You should see:** `✅ Local: http://localhost:5173/`

---

## TERMINAL 3: Browser

```
Open http://localhost:5173
Sign up → Create payroll → Download payslip
Done! ✅
```

---

## What Works Now

✅ User signup & login  
✅ Employee CRUD  
✅ Payroll creation  
✅ Auto-calculation (PF, ESIC, Tax)  
✅ Payslip download as PDF  
✅ Settings management  
✅ Team member invites  

---

## Next: Full Testing

```bash
cat /tmp/tiny_payroll/TESTING_GUIDE.md
```

This covers all workflows, edge cases, performance, security, responsive design.

---

**That's it! You're testing.** 🎉
