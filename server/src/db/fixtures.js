import bcrypt from "bcryptjs";
import pool, { queryWithContext, setWorkspaceContext } from "./pool.js";

/**
 * Create a complete test workspace with users, employees, etc.
 * Used for testing multi-tenant isolation.
 */
export async function createTestWorkspace(name = "Test Workspace") {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    // Create owner user
    const ownerEmail = `owner-${Date.now()}@test.local`;
    const ownerPassword = "testpassword123";
    const passwordHash = await bcrypt.hash(ownerPassword, 10);

    const userResult = await client.query(
      `INSERT INTO users (email, password_hash, full_name)
       VALUES ($1, $2, $3)
       RETURNING id, email`,
      [ownerEmail, passwordHash, `Owner ${name}`]
    );
    const ownerId = userResult.rows[0].id;

    // Create workspace
    const workspaceResult = await client.query(
      `INSERT INTO workspaces (owner_id, name, business_name)
       VALUES ($1, $2, $3)
       RETURNING id, name`,
      [ownerId, name, name]
    );
    const workspaceId = workspaceResult.rows[0].id;

    // Add owner as member
    await client.query(
      `INSERT INTO workspace_members (workspace_id, user_id, role)
       VALUES ($1, $2, 'owner')`,
      [workspaceId, ownerId]
    );

    // Set transaction-local RLS context before inserting into RLS-protected tables
    await setWorkspaceContext(client, workspaceId);

    // Create payroll settings
    await client.query(
      `INSERT INTO payroll_settings (workspace_id, working_days_per_month)
       VALUES ($1, 26)`,
      [workspaceId]
    );

    // Create sample employees
    const employees = [];
    for (let i = 1; i <= 3; i++) {
      const empResult = await client.query(
        `INSERT INTO employees 
         (workspace_id, full_name, email, designation, base_salary, overtime_rate, joining_date)
         VALUES ($1, $2, $3, $4, $5, $6, CURRENT_DATE)
         RETURNING id, full_name`,
        [
          workspaceId,
          `Employee ${i}`,
          `emp${i}-${Date.now()}@test.local`,
          `Role ${i}`,
          50000 + i * 10000,
          500,
        ]
      );
      employees.push(empResult.rows[0]);
    }

    // Create leave types
    const leaveTypes = [];
    const types = [
      { name: "Casual Leave", days: 12, paid: true },
      { name: "Sick Leave", days: 8, paid: true },
      { name: "Unpaid Leave", days: 0, paid: false },
    ];

    for (const type of types) {
      const ltResult = await client.query(
        `INSERT INTO leave_types (workspace_id, name, max_days_per_year, is_paid)
         VALUES ($1, $2, $3, $4)
         RETURNING id, name`,
        [workspaceId, type.name, type.days, type.paid]
      );
      leaveTypes.push(ltResult.rows[0]);
    }

    await client.query("COMMIT");

    return {
      workspace: {
        id: workspaceId,
        name,
      },
      owner: {
        id: ownerId,
        email: ownerEmail,
        password: ownerPassword,
      },
      employees,
      leaveTypes,
    };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Clean up test data (useful for test isolation)
 */
export async function deleteTestWorkspace(workspaceId) {
  const result = await pool.query(
    `DELETE FROM workspaces WHERE id = $1`,
    [workspaceId]
  );
  return result.rowCount;
}

/**
 * Test isolation: Verify one workspace cannot see another's data
 */
export async function testWorkspaceIsolation() {
  console.log("\n=== Testing Multi-Tenant Isolation ===\n");

  try {
    // Create two workspaces
    const ws1 = await createTestWorkspace("Workspace 1");
    const ws2 = await createTestWorkspace("Workspace 2");

    console.log(`✓ Created Workspace 1: ${ws1.workspace.name}`);
    console.log(`✓ Created Workspace 2: ${ws2.workspace.name}`);

    // Query employees from WS1 context
    const ws1Employees = await queryWithContext(
      "SELECT id, full_name FROM employees",
      [],
      ws1.workspace.id
    );
    console.log(
      `✓ WS1 sees ${ws1Employees.rows.length} employees (own employees)`
    );

    if (ws1Employees.rows.length !== 3) {
      throw new Error(
        `Expected 3 employees in WS1, got ${ws1Employees.rows.length}`
      );
    }

    // Query employees from WS2 context
    const ws2Employees = await queryWithContext(
      "SELECT id, full_name FROM employees",
      [],
      ws2.workspace.id
    );
    console.log(
      `✓ WS2 sees ${ws2Employees.rows.length} employees (own employees)`
    );

    if (ws2Employees.rows.length !== 3) {
      throw new Error(
        `Expected 3 employees in WS2, got ${ws2Employees.rows.length}`
      );
    }

    // Verify WS1 employees are different from WS2 employees
    const ws1Ids = ws1Employees.rows.map((e) => e.id);
    const ws2Ids = ws2Employees.rows.map((e) => e.id);

    const overlap = ws1Ids.filter((id) => ws2Ids.includes(id));
    if (overlap.length > 0) {
      throw new Error(
        `Workspaces can see each other's employees! IDs: ${overlap}`
      );
    }

    console.log("✓ WS1 and WS2 see completely separate employee lists");
    console.log("\n✅ All isolation tests passed!\n");

    // Cleanup
    await deleteTestWorkspace(ws1.workspace.id);
    await deleteTestWorkspace(ws2.workspace.id);
    console.log("✓ Cleaned up test workspaces");
  } catch (error) {
    console.error("❌ Isolation test failed:", error.message);
    throw error;
  }
}
