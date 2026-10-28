import dotenv from "dotenv";  // Ensure environment variables are loaded
import cors from "cors";
import express from "express";
import authRoutes from "./routes/auth.js";
import employeeRoutes from "./routes/employees.js";
import payrollRoutes from "./routes/payroll.js";
import payrollSettingsRoutes from "./routes/payroll-settings.js";
import { requireAuth, requireWorkspace } from "./middleware/auth.js";
import { runMigrations } from "./db/migrate.js";

dotenv.config();  // Load environment variables from .env file

const app = express();
const port = process.env.PORT || 5000;

app.use(cors({ origin: process.env.CORS_ORIGIN || "http://localhost:5173" }));
app.use(express.json());

app.get("/api/health", (_req, res) => {
  res.json({ ok: true });
});

// Auth routes (public)
app.use("/api/auth", authRoutes);

// Workspace routes (authenticated + workspace context)
app.use(
  "/api/employees",
  requireAuth,
  requireWorkspace,
  employeeRoutes
);
app.use(
  "/api/payroll",
  requireAuth,
  requireWorkspace,
  payrollRoutes
);
app.use(
  "/api/payroll-settings",
  requireAuth,
  requireWorkspace,
  payrollSettingsRoutes
);

// Global error handler
app.use((error, _req, res, _next) => {
  if (error.name === "ZodError") {
    return res.status(400).json({ message: "Invalid request", details: error.errors });
  }

  const status = error.statusCode || 500;
  res.status(status).json({ message: status === 500 ? "Server error" : error.message });
});

// Startup with migrations
async function start() {
  try {
    console.log("Running database migrations...");
    await runMigrations();
    console.log("✓ Migrations complete");

    app.listen(port, () => {
      console.log(`✓ Payroll API running on http://localhost:${port}`);
    });
  } catch (error) {
    console.error("❌ Failed to start server:", error.message);
    process.exit(1);
  }
}

start();
