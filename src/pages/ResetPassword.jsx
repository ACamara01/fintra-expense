import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import * as api from "../api";
import Field from "../components/Field";

// The page people land on after clicking the link in the password reset email
export default function ResetPassword() {
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      await api.setNewPassword(password);
      navigate("/");
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <div className="setup">
      <div className="setup-card">
        <div className="brand brand-dark"><span className="logo-mark">F</span> Fintra Expense</div>
        <h1>Choose a new password</h1>
        <p className="muted lead">Use at least 8 characters.</p>
        <form onSubmit={submit}>
          {error && <p className="alert alert-error" role="alert">{error}</p>}
          <Field label="New password" id="password" type="password" autoComplete="new-password"
            value={password} onChange={(e) => setPassword(e.target.value)} required />
          <button type="submit" className="btn btn-primary btn-block" disabled={busy}>Save password</button>
        </form>
        <p className="switch"><Link to="/login">Back to sign in</Link></p>
      </div>
    </div>
  );
}
