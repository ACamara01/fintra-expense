import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import * as api from "../api";
import { useAuth } from "../AuthContext";
import Field from "../components/Field";
import { CURRENCIES } from "../utils";

// Shared frame for the three setup screens
function SetupLayout({ title, subtitle, children }) {
  const { user, membership, signOut } = useAuth();
  if (membership) return <Navigate to="/" replace />; // already in a business

  return (
    <div className="setup">
      <div className="setup-card">
        <div className="brand brand-dark"><span className="logo-mark">F</span> Fintra Expense</div>
        <h1>{title}</h1>
        <p className="muted lead">{subtitle}</p>
        {children}
      </div>
      <p className="setup-foot">
        Signed in as {user.email}. <button type="button" className="link-btn" onClick={signOut}>Sign out</button>
      </p>
    </div>
  );
}

export function Start() {
  return (
    <SetupLayout title="Set up your business" subtitle="Choose how you want to get started.">
      <div className="choices">
        <Link to="/start/create" className="choice">
          <strong>Create a business</strong>
          <span>You own or run the business. You become the owner and can invite up to 4 more people.</span>
        </Link>
        <Link to="/start/join" className="choice">
          <strong>Join a business</strong>
          <span>Someone gave you an invite code. You join as staff.</span>
        </Link>
      </div>
    </SetupLayout>
  );
}

export function CreateBusiness() {
  const { user, refresh } = useAuth();
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [currency, setCurrency] = useState("GMD");
  const [error, setError] = useState("");

  async function submit(e) {
    e.preventDefault();
    try {
      await api.createBusiness(user, { name, currency });
      await refresh();
      navigate("/");
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <SetupLayout title="Create a business" subtitle="You can change these later in Business settings.">
      <form onSubmit={submit}>
        {error && <p className="alert alert-error" role="alert">{error}</p>}
        <Field label="Business name" id="name" value={name} onChange={(e) => setName(e.target.value)} required />
        <Field as="select" label="Currency" id="currency" value={currency} onChange={(e) => setCurrency(e.target.value)}>
          {CURRENCIES.map((c) => <option key={c}>{c}</option>)}
        </Field>
        <button type="submit" className="btn btn-primary btn-block">Create business</button>
      </form>
      <p className="switch"><Link to="/start">Back</Link></p>
    </SetupLayout>
  );
}

export function JoinBusiness() {
  const { user, refresh } = useAuth();
  const navigate = useNavigate();
  const [code, setCode] = useState("");
  const [error, setError] = useState("");

  async function submit(e) {
    e.preventDefault();
    try {
      await api.joinBusiness(user, code);
      await refresh();
      navigate("/");
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <SetupLayout title="Join a business" subtitle="Enter the 6 character invite code from your business owner.">
      <form onSubmit={submit}>
        {error && <p className="alert alert-error" role="alert">{error}</p>}
        <Field label="Invite code" id="code" className="code-input" maxLength={6} autoComplete="off"
          value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} required />
        <button type="submit" className="btn btn-primary btn-block">Join business</button>
      </form>
      <p className="switch"><Link to="/start">Back</Link></p>
    </SetupLayout>
  );
}
