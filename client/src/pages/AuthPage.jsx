import { useState } from "react";
import { Building2, LogIn } from "lucide-react";

export default function AuthPage({ onAuth }) {
  const [mode, setMode] = useState("login");
  const [error, setError] = useState("");
  const [form, setForm] = useState({
    businessName: "",
    ownerName: "",
    email: "",
    password: ""
  });

  function updateField(event) {
    setForm({ ...form, [event.target.name]: event.target.value });
  }

  async function submit(event) {
    event.preventDefault();
    setError("");
    try {
      await onAuth(mode === "login" ? "/auth/login" : "/auth/signup", form);
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <main className="auth-layout">
      <section className="auth-panel">
        <div className="brand-row">
          <Building2 size={28} />
          <div>
            <h1>Tiny Payroll</h1>
            <p>One-click salaries for teams under 10.</p>
          </div>
        </div>

        <div className="segmented">
          <button className={mode === "login" ? "active" : ""} onClick={() => setMode("login")}>
            Login
          </button>
          <button className={mode === "signup" ? "active" : ""} onClick={() => setMode("signup")}>
            Sign up
          </button>
        </div>

        <form onSubmit={submit} className="form-stack">
          {mode === "signup" && (
            <>
              <label>
                Business name
                <input name="businessName" value={form.businessName} onChange={updateField} required />
              </label>
              <label>
                Owner name
                <input name="ownerName" value={form.ownerName} onChange={updateField} required />
              </label>
            </>
          )}
          <label>
            Email
            <input name="email" type="email" value={form.email} onChange={updateField} required />
          </label>
          <label>
            Password
            <input name="password" type="password" value={form.password} onChange={updateField} required minLength={8} />
          </label>
          {error && <p className="error">{error}</p>}
          <button className="primary-button" type="submit">
            <LogIn size={18} />
            {mode === "login" ? "Login" : "Create workspace"}
          </button>
        </form>
      </section>
    </main>
  );
}
