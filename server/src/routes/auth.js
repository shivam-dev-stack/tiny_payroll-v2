import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { Router } from "express";
import { z } from "zod";
import pool, { isValidUuid, setWorkspaceContext } from "../db/pool.js";
import { requireAuth, requireWorkspace, requireRole } from "../middleware/auth.js";

const router = Router();

// Schemas
const signupSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
  fullName: z.string().min(2),
  workspaceName: z.string().min(2),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

const inviteMemberSchema = z.object({
  email: z.string().email(),
  role: z.enum(["admin", "hr", "manager", "employee"]),
});

const updateWorkspaceSchema = z
  .object({
    name: z.string().trim().min(2).optional(),
    businessName: z.string().trim().min(2).optional(),
  })
  .refine((data) => data.name !== undefined || data.businessName !== undefined, {
    message: "At least one field (name or businessName) is required",
  });

function createToken(user, workspaceId = null) {
  const payload = {
    id: user.id,
    email: user.email,
    fullName: user.full_name,
  };
  if (workspaceId) {
    payload.workspaceId = workspaceId;
  }

  return jwt.sign(payload, process.env.JWT_SECRET, { expiresIn: "7d" });
}

// POST /api/auth/signup — Create user + workspace
router.post("/signup", async (req, res, next) => {
  const client = await pool.connect();
  try {
    const input = signupSchema.parse(req.body);
    const passwordHash = await bcrypt.hash(input.password, 10);

    await client.query("BEGIN");

    // Create user
    const userResult = await client.query(
      `INSERT INTO users (email, password_hash, full_name)
       VALUES ($1, $2, $3)
       RETURNING id, email, full_name`,
      [input.email.toLowerCase(), passwordHash, input.fullName]
    );
    const userId = userResult.rows[0].id;

    // Create workspace
    const wsResult = await client.query(
      `INSERT INTO workspaces (owner_id, name, business_name)
       VALUES ($1, $2, $3)
       RETURNING id, name, created_at`,
      [userId, input.workspaceName, input.workspaceName]
    );
    const workspaceId = wsResult.rows[0].id;

    // Add owner as member
    await client.query(
      `INSERT INTO workspace_members (workspace_id, user_id, role)
       VALUES ($1, $2, 'owner')`,
      [workspaceId, userId]
    );

    // Create default payroll settings (with RLS context for transaction)
    await setWorkspaceContext(client, workspaceId);
    await client.query(
      `INSERT INTO payroll_settings (workspace_id)
       VALUES ($1)`,
      [workspaceId]
    );

    await client.query("COMMIT");

    const user = userResult.rows[0];
    res.status(201).json({
      user: {
        id: user.id,
        email: user.email,
        fullName: user.full_name,
      },
      workspace: {
        id: wsResult.rows[0].id,
        name: wsResult.rows[0].name,
        role: "owner",
        created_at: wsResult.rows[0].created_at,
      },
      token: createToken(user, workspaceId),
    });
  } catch (error) {
    await client.query("ROLLBACK");
    if (error.code === "23505") {
      return res.status(409).json({ message: "Email is already registered" });
    }
    console.error("Signup error:", error);
    return next(error);
  } finally {
    client.release();
  }
});

// POST /api/auth/login — Authenticate user
router.post("/login", async (req, res, next) => {
  try {
    const input = loginSchema.parse(req.body);

    const userResult = await pool.query(
      `SELECT id, email, password_hash, full_name FROM users WHERE email = $1`,
      [input.email.toLowerCase()]
    );

    const user = userResult.rows[0];
    if (
      !user ||
      !(await bcrypt.compare(input.password, user.password_hash))
    ) {
      return res.status(401).json({ message: "Invalid email or password" });
    }

    // Get user's workspaces
    const wsResult = await pool.query(
      `SELECT w.id, w.name, w.created_at, wm.role
       FROM workspaces w
       JOIN workspace_members wm ON w.id = wm.workspace_id
       WHERE wm.user_id = $1
       ORDER BY w.created_at DESC`,
      [user.id]
    );

    res.json({
      user: {
        id: user.id,
        email: user.email,
        fullName: user.full_name,
      },
      workspaces: wsResult.rows,
      token: createToken(user),
    });
  } catch (error) {
    console.error("Login error:", error);
    return next(error);
  }
});

// GET /api/auth/me — Get current user
router.get("/me", requireAuth, async (req, res, next) => {
  try {
    const userResult = await pool.query(
      `SELECT id, email, full_name FROM users WHERE id = $1`,
      [req.user.id]
    );

    const user = userResult.rows[0];
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    // Get user's workspaces
    const wsResult = await pool.query(
      `SELECT w.id, w.name, w.created_at, wm.role
       FROM workspaces w
       JOIN workspace_members wm ON w.id = wm.workspace_id
       WHERE wm.user_id = $1
       ORDER BY w.created_at DESC`,
      [req.user.id]
    );

    res.json({
      user: {
        id: user.id,
        email: user.email,
        fullName: user.full_name,
      },
      workspaces: wsResult.rows,
    });
  } catch (error) {
    console.error("Get me error:", error);
    return next(error);
  }
});

// GET /api/workspace — Get current workspace details
router.get(
  "/workspace",
  requireAuth,
  requireWorkspace,
  async (req, res, next) => {
    try {
      const result = await pool.query(
        `SELECT id, name, business_name, owner_id, created_at
         FROM workspaces WHERE id = $1`,
        [req.workspace.id]
      );

      if (result.rows.length === 0) {
        return res.status(404).json({ message: "Workspace not found" });
      }

      res.json({ workspace: result.rows[0] });
    } catch (error) {
      console.error("Get workspace error:", error);
      return next(error);
    }
  }
);

// PATCH /api/workspace — Update workspace settings
router.patch(
  "/workspace",
  requireAuth,
  requireWorkspace,
  requireRole("owner", "admin"),
  async (req, res, next) => {
    try {
      const input = updateWorkspaceSchema.parse(req.body);

      const result = await pool.query(
        `UPDATE workspaces
         SET name = COALESCE($1, name),
             business_name = COALESCE($2, business_name)
         WHERE id = $3
         RETURNING id, name, business_name`,
        [input.name ?? null, input.businessName ?? null, req.workspace.id]
      );

      res.json({ workspace: result.rows[0] });
    } catch (error) {
      console.error("Update workspace error:", error);
      return next(error);
    }
  }
);

// GET /api/workspace/members — List workspace members
router.get(
  "/workspace/members",
  requireAuth,
  requireWorkspace,
  async (req, res, next) => {
    try {
      const result = await pool.query(
        `SELECT wm.id, u.id as user_id, u.email, u.full_name, wm.role, wm.joined_at
         FROM workspace_members wm
         JOIN users u ON wm.user_id = u.id
         WHERE wm.workspace_id = $1
         ORDER BY wm.joined_at DESC`,
        [req.workspace.id]
      );

      res.json({ members: result.rows });
    } catch (error) {
      console.error("Get members error:", error);
      return next(error);
    }
  }
);

// POST /api/workspace/members — Invite member to workspace
router.post(
  "/workspace/members",
  requireAuth,
  requireWorkspace,
  requireRole("owner", "admin", "hr"),
  async (req, res, next) => {
    try {
      const input = inviteMemberSchema.parse(req.body);

      // Check if user exists
      const userResult = await pool.query(
        `SELECT id FROM users WHERE email = $1`,
        [input.email.toLowerCase()]
      );

      if (userResult.rows.length === 0) {
        return res
          .status(400)
          .json({ message: "User not found. They must sign up first." });
      }

      const userId = userResult.rows[0].id;

      // Check if already a member
      const memberResult = await pool.query(
        `SELECT id FROM workspace_members 
         WHERE workspace_id = $1 AND user_id = $2`,
        [req.workspace.id, userId]
      );

      if (memberResult.rows.length > 0) {
        return res
          .status(409)
          .json({ message: "User is already a member of this workspace" });
      }

      // Add member
      const addResult = await pool.query(
        `INSERT INTO workspace_members (workspace_id, user_id, role, invited_by)
         VALUES ($1, $2, $3, $4)
         RETURNING id, role`,
        [req.workspace.id, userId, input.role, req.user.id]
      );

      res.status(201).json({ member: addResult.rows[0] });
    } catch (error) {
      console.error("Invite member error:", error);
      return next(error);
    }
  }
);

// DELETE /api/workspace/members/:memberId — Remove member
router.delete(
  "/workspace/members/:memberId",
  requireAuth,
  requireWorkspace,
  requireRole("owner", "admin"),
  async (req, res, next) => {
    try {
      if (!isValidUuid(req.params.memberId)) {
        return res.status(400).json({ message: "Invalid member ID" });
      }

      // Prevent removing the owner and enforce workspace scoping
      const memberResult = await pool.query(
        `SELECT wm.user_id, w.owner_id
         FROM workspace_members wm
         JOIN workspaces w ON wm.workspace_id = w.id
         WHERE wm.id = $1 AND wm.workspace_id = $2`,
        [req.params.memberId, req.workspace.id]
      );

      if (memberResult.rows.length === 0) {
        return res.status(404).json({ message: "Member not found" });
      }

      const { user_id: userId, owner_id: ownerId } = memberResult.rows[0];

      if (userId === ownerId) {
        return res
          .status(400)
          .json({ message: "Cannot remove workspace owner" });
      }

      await pool.query(
        `DELETE FROM workspace_members WHERE id = $1 AND workspace_id = $2`,
        [req.params.memberId, req.workspace.id]
      );

      res.status(204).send();
    } catch (error) {
      console.error("Remove member error:", error);
      return next(error);
    }
  }
);

export default router;
