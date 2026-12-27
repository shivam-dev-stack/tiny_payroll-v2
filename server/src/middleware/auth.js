import jwt from "jsonwebtoken";
import pool, { isValidUuid } from "../db/pool.js";

export function requireAuth(req, res, next) {
  const header = req.headers.authorization;

  if (!header?.startsWith("Bearer ")) {
    return res.status(401).json({ message: "Missing auth token" });
  }

  try {
    const token = header.slice("Bearer ".length);
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.user = decoded;
    return next();
  } catch {
    return res.status(401).json({ message: "Invalid auth token" });
  }
}

// Middleware: Verify workspace access and attach workspace context.
// Routes that query RLS-protected tables must use queryWithContext/withWorkspaceTransaction
// so set_config('app.workspace_id', $1, true) runs inside a transaction on the same connection.
export async function requireWorkspace(req, res, next) {
  const workspaceId = req.headers["x-workspace-id"];
  const userId = req.user?.id;

  if (!workspaceId) {
    return res.status(400).json({ message: "Missing X-Workspace-Id header" });
  }

  if (!isValidUuid(workspaceId)) {
    return res.status(400).json({ message: "Invalid X-Workspace-Id header" });
  }

  if (!userId) {
    return res.status(401).json({ message: "User not authenticated" });
  }

  try {
    // Verify user is member of this workspace
    const result = await pool.query(
      `SELECT role FROM workspace_members 
       WHERE workspace_id = $1 AND user_id = $2`,
      [workspaceId, userId]
    );

    if (result.rows.length === 0) {
      return res.status(403).json({ message: "Not a member of this workspace" });
    }

    // Attach workspace info to request
    req.workspace = {
      id: workspaceId,
      role: result.rows[0].role,
    };

    return next();
  } catch (error) {
    console.error("Workspace middleware error:", error.message);
    return res.status(500).json({ message: "Internal server error" });
  }
}

// Middleware: Verify specific role
export function requireRole(...allowedRoles) {
  return (req, res, next) => {
    const userRole = req.workspace?.role;

    if (!userRole || !allowedRoles.includes(userRole)) {
      return res
        .status(403)
        .json({ message: "Insufficient permissions for this action" });
    }

    return next();
  };
}
