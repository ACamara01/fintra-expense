import { useState } from "react";
import * as api from "../api";
import { useAuth } from "../AuthContext";
import Field from "../components/Field";
import { ROLE_LABELS } from "../utils";

export default function Profile() {
  const { user, membership, refresh, signOut } = useAuth();
  const { business, role } = membership;

  const [name, setName] = useState(user.name);
  const [nameMsg, setNameMsg] = useState("");

  const [pw, setPw] = useState({ current: "", next: "" });
  const [pwMsg, setPwMsg] = useState({ type: "", text: "" });

  async function saveName(e) {
    e.preventDefault();
    await api.updateProfile(user, { name });
    await refresh();
    setNameMsg("Saved.");
  }

  async function savePassword(e) {
    e.preventDefault();
    try {
      await api.changePassword(user, pw);
      setPw({ current: "", next: "" });
      setPwMsg({ type: "success", text: "Password changed." });
    } catch (err) {
      setPwMsg({ type: "error", text: err.message });
    }
  }

  async function reset() {
    if (window.confirm("This deletes all demo accounts, businesses and expenses in this browser. Continue?")) {
      await api.resetDemo();
      await refresh();
    }
  }

  return (
    <>
      <header className="page-head">
        <div>
          <h1>Profile</h1>
          <p className="muted">Your account and business details.</p>
        </div>
        <button type="button" className="btn btn-secondary" onClick={signOut}>Sign out</button>
      </header>

      <form className="card form-card" onSubmit={saveName}>
        <h2>Account</h2>
        <Field label="Full name" id="name" value={name} onChange={(e) => { setName(e.target.value); setNameMsg(""); }} required />
        <Field label="Email" id="email" value={user.email} disabled />
        <div className="form-actions">
          {nameMsg && <span className="muted" role="status">{nameMsg}</span>}
          <button type="submit" className="btn btn-primary">Save changes</button>
        </div>
      </form>

      <section className="card form-card">
        <h2>Business</h2>
        <dl className="details">
          <div><dt>Business</dt><dd>{business.name}</dd></div>
          <div><dt>Your role</dt><dd>{ROLE_LABELS[role]}</dd></div>
          <div><dt>Currency</dt><dd>{business.currency}</dd></div>
        </dl>
      </section>

      <form className="card form-card" onSubmit={savePassword}>
        <h2>Change password</h2>
        {pwMsg.text && <p className={"alert alert-" + pwMsg.type} role="status">{pwMsg.text}</p>}
        <Field label="Current password" id="current" type="password" autoComplete="current-password"
          value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} required />
        <Field label="New password" id="next" type="password" autoComplete="new-password" hint="At least 8 characters."
          value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} required />
        <div className="form-actions">
          <button type="submit" className="btn btn-primary">Change password</button>
        </div>
      </form>

      <section className="card form-card">
        <h2>Demo tools</h2>
        <p className="muted">While we build with fake data, this clears everything saved in this browser.</p>
        <div className="form-actions">
          <button type="button" className="btn btn-danger" onClick={reset}>Reset demo data</button>
        </div>
      </section>
    </>
  );
}
