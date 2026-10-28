import { useEffect, useMemo, useState } from "react";
import { LogOut, Plus, Save, Calculator } from "lucide-react";
import { api } from "../api/client.js";
import EmployeeForm from "../components/EmployeeForm.jsx";
import PayrollTable from "../components/PayrollTable.jsx";

export default function Dashboard({ client, onLogout }) {
  const [employees, setEmployees] = useState([]);
  const [payrollRuns, setPayrollRuns] = useState([]);
  const [payrollMonth, setPayrollMonth] = useState(new Date().toISOString().slice(0, 7));
  const [items, setItems] = useState([]);
  const [calculated, setCalculated] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    refresh();
  }, []);

  async function refresh() {
    const [employeeData, payrollData] = await Promise.all([api("/employees"), api("/payroll")]);
    setEmployees(employeeData.employees);
    setPayrollRuns(payrollData.payrollRuns);
    setItems((current) => {
      const currentById = new Map(current.map((item) => [item.employeeId, item]));
      return employeeData.employees.map((employee) => ({
        employeeId: employee.id,
        paidLeaveDays: currentById.get(employee.id)?.paidLeaveDays || 0,
        unpaidAbsenceDays: currentById.get(employee.id)?.unpaidAbsenceDays || 0,
        overtimeHours: currentById.get(employee.id)?.overtimeHours || 0,
        festivalBonus: currentById.get(employee.id)?.festivalBonus || 0,
        otherBonus: currentById.get(employee.id)?.otherBonus || 0,
        otherDeductions: currentById.get(employee.id)?.otherDeductions || 0,
        workingDays: currentById.get(employee.id)?.workingDays || 26
      }));
    });
  }

  async function addEmployee(payload) {
    await api("/employees", {
      method: "POST",
      body: JSON.stringify(payload)
    });
    await refresh();
  }

  function updateItem(employeeId, field, value) {
    setItems((current) =>
      current.map((item) => (item.employeeId === employeeId ? { ...item, [field]: Number(value) } : item))
    );
    setCalculated(null);
  }

  async function calculate() {
    setError("");
    try {
      const data = await api("/payroll/calculate", {
        method: "POST",
        body: JSON.stringify({ payrollMonth, items })
      });
      setCalculated(data);
    } catch (err) {
      setError(err.message);
    }
  }

  async function savePayroll() {
    setError("");
    try {
      await api("/payroll", {
        method: "POST",
        body: JSON.stringify({ payrollMonth, items })
      });
      await refresh();
      await calculate();
    } catch (err) {
      setError(err.message);
    }
  }

  const activeTotal = useMemo(
    () => employees.reduce((sum, employee) => sum + Number(employee.base_salary), 0),
    [employees]
  );

  return (
    <main className="app-shell">
      <header className="topbar">
        <div>
          <span className="eyebrow">Client workspace</span>
          <h1>{client.business_name || client.businessName}</h1>
        </div>
        <button className="icon-button" onClick={onLogout} title="Logout" aria-label="Logout">
          <LogOut size={20} />
        </button>
      </header>

      <section className="metrics-grid">
        <div className="metric">
          <span>Employees</span>
          <strong>{employees.length}</strong>
        </div>
        <div className="metric">
          <span>Monthly base payroll</span>
          <strong>₹{activeTotal.toLocaleString("en-IN")}</strong>
        </div>
        <div className="metric">
          <span>Saved payroll runs</span>
          <strong>{payrollRuns.length}</strong>
        </div>
      </section>

      <section className="workspace-grid">
        <aside className="side-panel">
          <h2>Add employee</h2>
          <EmployeeForm onSubmit={addEmployee} />
        </aside>

        <section className="payroll-panel">
          <div className="section-heading">
            <div>
              <h2>Monthly payroll</h2>
              <p>Enter variable pay items and process salaries.</p>
            </div>
            <label className="month-picker">
              Month
              <input type="month" value={payrollMonth} onChange={(event) => setPayrollMonth(event.target.value)} />
            </label>
          </div>

          {employees.length === 0 ? (
            <div className="empty-state">
              <Plus size={22} />
              Add employees before running payroll.
            </div>
          ) : (
            <>
              <PayrollTable
                employees={employees}
                items={items}
                calculated={calculated}
                onChange={updateItem}
              />
              {error && <p className="error">{error}</p>}
              <div className="action-row">
                <button className="secondary-button" onClick={calculate}>
                  <Calculator size={18} />
                  Calculate
                </button>
                <button className="primary-button" onClick={savePayroll}>
                  <Save size={18} />
                  Save payroll
                </button>
              </div>
            </>
          )}
        </section>
      </section>
    </main>
  );
}
