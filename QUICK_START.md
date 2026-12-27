# Quick Start Guide — From Zero to Testing in 10 Minutes

**Goal:** Get the backend and frontend running locally so you can test all features  
**Time:** ~10 minutes  
**Prerequisite:** Node.js 18+, PostgreSQL running  

---

## Step 1: Backend Setup (5 minutes)

### 1a. Create package.json

```bash
cd /tmp/tiny_payroll/server

cat > package.json << 'EOF'
{
  "name": "tiny-payroll-server",
  "version": "1.0.0",
  "description": "India Payroll + HRMS SaaS Backend",
  "main": "src/index.js",
  "type": "module",
  "scripts": {
    "start": "node src/index.js",
    "test": "node src/__tests__/phase2.test.js"
  },
  "dependencies": {
    "express": "^4.18.2",
    "pg": "^8.10.0",
    "bcryptjs": "^2.4.3",
    "jsonwebtoken": "^9.1.0",
    "dotenv": "^16.3.1",
    "cors": "^2.8.5"
  }
}
