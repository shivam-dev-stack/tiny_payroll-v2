const fields = [
  ["paidLeaveDays", "Paid leave"],
  ["unpaidAbsenceDays", "Unpaid absent"],
  ["overtimeHours", "OT hours"],
  ["festivalBonus", "Festival bonus"],
  ["otherBonus", "Other bonus"],
  ["otherDeductions", "Deductions"]
];

function currency(value) {
  return `₹${Number(value || 0).toLocaleString("en-IN")}`;
}

export default function PayrollTable({ employees, items, calculated, onChange }) {
  const calculatedById = new Map((calculated?.items || []).map((item) => [item.employeeId, item]));

  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Employee</th>
            <th>Base</th>
            {fields.map(([, label]) => (
              <th key={label}>{label}</th>
            ))}
            <th>Net salary</th>
          </tr>
        </thead>
        <tbody>
          {employees.map((employee) => {
            const item = items.find((entry) => entry.employeeId === employee.id);
            const calculatedItem = calculatedById.get(employee.id);

            return (
              <tr key={employee.id}>
                <td>
                  <strong>{employee.full_name}</strong>
                  <span>{employee.role || "Employee"}</span>
                </td>
                <td>{currency(employee.base_salary)}</td>
                {fields.map(([field, label]) => (
                  <td key={field}>
                    <input
                      aria-label={`${label} for ${employee.full_name}`}
                      type="number"
                      min="0"
                      value={item?.[field] || 0}
                      onChange={(event) => onChange(employee.id, field, event.target.value)}
                    />
                  </td>
                ))}
                <td className="net-cell">{calculatedItem ? currency(calculatedItem.netSalary) : "Pending"}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {calculated && (
        <div className="total-row">
          <span>Total payout</span>
          <strong>{currency(calculated.totalNetSalary)}</strong>
        </div>
      )}
    </div>
  );
}
