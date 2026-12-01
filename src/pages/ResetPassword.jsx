import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import * as api from "../api";
import { useAuth } from "../AuthContext";
import { supabase } from "../supabaseClient";
import Field from "../components/Field";

export default function ResetPassword() {
  const navigate = useNavigate();
  const { refresh } = useAuth();
  const [ready, setReady] = useState(false);     // a valid recovery session exists
  const [checked, setChecked] = useState(false); // we finished looking for one
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY" || (event === "SIGNED_IN" && session)) setReady(true);
    });
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) setReady(true);
      setChecked(true);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  async function submit(e) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      await api.setNewPassword(password);
      await refresh();
      navigate("/");
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <div className="setup">
      <div className="setup-card">
        <div className="brand brand-dark"><span className="logo-mark">FE</span> Fintra Expense</div>
        {checked && !ready ? (
          <>
            <h1>Link expired</h1>
            <p className="alert alert-error" role="alert">
              This reset link is invalid or has already been used. Please request a new one.
            </p>
            <p className="switch"><Link to="/forgot">Send a new link</Link></p>
          </>
        ) : (
          <>
            <h1>Choose a new password</h1>
            <p className="muted lead">Use at least 8 characters.</p>
            <form onSubmit={submit}>
              {error && <p className="alert alert-error" role="alert">{error}</p>}
              <Field label="New password" id="password" type="password" autoComplete="new-password"
                value={password} onChange={(e) => setPassword(e.target.value)} required />
              <button type="submit" className="btn btn-primary btn-block" disabled={busy || !ready}>
                Save password
              </button>
            </form>
            <p className="switch"><Link to="/login">Back to sign in</Link></p>
          </>
        )}
      </div>
    </div>
  );
}