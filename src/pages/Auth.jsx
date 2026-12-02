import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import * as api from "../api";
import { useAuth } from "../AuthContext";
import Field from "../components/Field";

// Shared frame for Sign in, Sign up and Forgot password
function AuthLayout({ title, subtitle, children }) {
  return (
    <div className="auth">
      <aside className="auth-aside">
        <div>
          <img src="/logo.png" alt="Fintra Expense" style={{ width: "180px", height: "auto" }} />
        </div>
        <div>
          <h2>Know who spent it and who approved it.</h2>
          <ul className="points">
            <li>Staff add expenses with a receipt photo.</li>
            <li>Owners, managers and finance review in one place.</li>
            <li>Every decision is recorded with a name and a time.</li>
          </ul>
        </div>
      </aside>
      <main className="auth-main">
        <div className="auth-card">
          <div className="brand brand-mobile"><span className="logo-mark">FE</span> Fintra Expense</div>
          <h1>{title}</h1>
          <p className="muted lead">{subtitle}</p>
          {children}
        </div>
      </main>
    </div>
  );
}

// Keeps form values, error text and "busy" state for any form on this page.
// form.field("email") gives an input its id, name, value and onChange in one go.
function useForm(initial, action) {
  const [values, setValues] = useState(initial);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const update = (e) => setValues({ ...values, [e.target.name]: e.target.value });

  async function submit(e) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      await action(values);
      // On success we stay busy on purpose: the page is about to change, so the loader
      // keeps covering the screen instead of flickering off for a moment.
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }
  return { values, update, submit, error, busy };
}

export function Login() {
  const { refresh } = useAuth();
  const navigate = useNavigate();
  const form = useForm({ email: "", password: "" }, async (v) => {
    await api.signIn(v);
    await refresh();
    navigate("/");
  });

  return (
    <AuthLayout title="Sign in" subtitle="Welcome back. Enter your details to continue.">
      <form onSubmit={form.submit}>
        {form.error && <p className="alert alert-error" role="alert">{form.error}</p>}
        <Field label="Email" id="email" name="email" type="email" autoComplete="email"
          value={form.values.email} onChange={form.update} required />
        <Field label="Password" id="password" name="password" type="password" autoComplete="current-password"
          value={form.values.password} onChange={form.update} required />
        <p className="right"><Link to="/forgot">Forgot password?</Link></p>
        <button type="submit" className="btn btn-primary btn-block" disabled={form.busy}>Sign in</button>
      </form>
      <p className="switch">New to Fintra Expense? <Link to="/signup">Create an account</Link></p>
    </AuthLayout>
  );
}

export function Signup() {
  const { refresh } = useAuth();
  const navigate = useNavigate();
  const [sentTo, setSentTo] = useState(""); // set when we are waiting for the person to confirm their email
  const form = useForm({ name: "", email: "", password: "" }, async (v) => {
    const result = await api.signUp(v);
    if (result.needsConfirmation) {
      setSentTo(v.email);
      return;
    }
    await refresh();
    navigate("/start");
  });

  if (sentTo) {
    return (
      <AuthLayout title="Check your email" subtitle="One more step.">
        <p className="alert alert-success" role="status">
          We sent a confirmation link to {sentTo}. Open it, then come back and sign in.
        </p>
        <p className="switch"><Link to="/login">Go to sign in</Link></p>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title="Create your account" subtitle="Next you will create a business or join one.">
      <form onSubmit={form.submit}>
        {form.error && <p className="alert alert-error" role="alert">{form.error}</p>}
        <Field label="Full name" id="name" name="name" autoComplete="name"
          value={form.values.name} onChange={form.update} required />
        <Field label="Email" id="email" name="email" type="email" autoComplete="email"
          value={form.values.email} onChange={form.update} required />
        <Field label="Password" id="password" name="password" type="password" autoComplete="new-password"
          hint="At least 8 characters." value={form.values.password} onChange={form.update} required />
        <button type="submit" className="btn btn-primary btn-block" disabled={form.busy}>Create account</button>
      </form>
      <p className="switch">Already have an account? <Link to="/login">Sign in</Link></p>
    </AuthLayout>
  );
}

export function Forgot() {
  const [sent, setSent] = useState(false);
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");

  async function submit(e) {
    e.preventDefault();
    setError("");
    try {
      await api.sendPasswordReset(email);
    setSent(true);
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <AuthLayout title="Reset your password" subtitle="Enter your email and we will send you a reset link.">
      {sent ? (
        <p className="alert alert-success" role="status">
          If an account exists for {email}, a reset link is on its way.
        </p>
      ) : (
        <form onSubmit={submit}>
          {error && <p className="alert alert-error" role="alert">{error}</p>}
          <Field label="Email" id="email" type="email" autoComplete="email"
            value={email} onChange={(e) => setEmail(e.target.value)} required />
          <button type="submit" className="btn btn-primary btn-block">Send reset link</button>
        </form>
      )}
      <p className="switch"><Link to="/login">Back to sign in</Link></p>
    </AuthLayout>
  );
}
