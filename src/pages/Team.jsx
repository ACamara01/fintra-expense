import { useCallback, useEffect, useState } from "react";
import * as api from "../api";
import { useAuth } from "../AuthContext";
import Dialog from "../components/Dialog";
import InviteCode from "../components/InviteCode";
import { ROLE_LABELS } from "../utils";

export default function Team() {
  const { user, membership, refresh } = useAuth();
  const { business } = membership;
  const [members, setMembers] = useState(null);
  const [error, setError] = useState("");
  const [removing, setRemoving] = useState(null); // the member we are about to remove

  const load = useCallback(() => api.getMembers(user).then(setMembers), [user]);
  useEffect(() => { load(); }, [load]);

  if (!members) return null;

  const full = members.length >= api.MAX_MEMBERS;

  // Runs an action, then reloads the list. Shows the message if the rule says no.
  async function run(action) {
    setError("");
    try {
      await action();
      await load();
      await refresh();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <>
      <header className="page-head">
        <div>
          <h1>Team</h1>
          <p className="muted">{members.length} of {api.MAX_MEMBERS} members</p>
        </div>
      </header>

      {error && <p className="alert alert-error" role="alert">{error}</p>}

      <section className="card form-card">
        <h2>Invite code</h2>
        <p className="muted">
          {full
            ? "Your team is full. Remove someone before inviting another person."
            : "Share this code. After signing up, people choose Join a business and enter it. They join as staff, and you can change their role below."}
        </p>
        <InviteCode code={business.invite_code} onRegenerate={() => run(() => api.regenerateInviteCode(user))} />
        <small className="hint">Making a new code stops the old one from working.</small>
      </section>

      <section className="card section">
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr><th>Name</th><th>Email</th><th>Role</th><th /></tr>
            </thead>
            <tbody>
              {members.map((m) => {
                const you = m.id === user.id;
                return (
                  <tr key={m.id}>
                    <td data-label="Name">{m.name}{you && <span className="sub">You</span>}</td>
                    <td data-label="Email">{m.email}</td>
                    <td data-label="Role">
                      {you ? (
                        ROLE_LABELS[m.role]
                      ) : (
                        <select aria-label={`Role for ${m.name}`} value={m.role}
                          onChange={(e) => run(() => api.changeRole(user, m.id, e.target.value))}>
                          <option value="manager">Manager</option>
                          <option value="finance">Finance</option>
                          <option value="staff">Staff</option>
                        </select>
                      )}
                    </td>
                    <td data-label="" className="num">
                      {!you && (
                        <button type="button" className="btn btn-danger btn-sm" onClick={() => setRemoving(m)}>Remove</button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card form-card">
        <h2>What each role can do</h2>
        <dl className="details">
          <div><dt>Owner</dt><dd>Everything, including team and settings</dd></div>
          <div><dt>Manager</dt><dd>Review expenses, mark paid, export</dd></div>
          <div><dt>Finance</dt><dd>Review expenses, mark paid, export</dd></div>
          <div><dt>Staff</dt><dd>Add expenses and see their own status</dd></div>
        </dl>
      </section>

      <Dialog open={Boolean(removing)} title={removing ? `Remove ${removing.name}?` : ""} onClose={() => setRemoving(null)}>
        <p className="muted">They lose access straight away. Their past expenses stay in your records.</p>
        <div className="form-actions">
          <button type="button" className="btn btn-secondary" onClick={() => setRemoving(null)}>Cancel</button>
          <button type="button" className="btn btn-danger-solid"
            onClick={() => { const who = removing; setRemoving(null); run(() => api.removeMember(user, who.id)); }}>
            Remove member
          </button>
        </div>
      </Dialog>
    </>
  );
}
