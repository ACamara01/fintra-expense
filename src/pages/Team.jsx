
import { useCallback, useEffect, useState } from "react";
import * as api from "../api";
import { useAuth } from "../AuthContext";
import Dialog from "../components/Dialog";
import Field from "../components/Field";
import { ROLE_LABELS } from "../utils";

export default function Team() {
  const { user, membership, refresh } = useAuth();
  const { business } = membership;

  const [members, setMembers] = useState(null);
  const [invites, setInvites] = useState([]); // codes that are still waiting to be used
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [removing, setRemoving] = useState(null); // the member we are about to remove
  const [adding, setAdding] = useState(false); // is the Add member dialog open?
  const [form, setForm] = useState({ email: "", role: "staff" });
  const [sendingId, setSendingId] = useState(null); // the code whose email is being sent

  const load = useCallback(async () => {
    setMembers(await api.getMembers());
    setInvites(await api.getMemberInvites());
  }, []);
  useEffect(() => { load(); }, [load]);

  if (!members) return null;

  // Members and waiting codes both use up a place
  const full = members.length + invites.length >= api.MAX_MEMBERS;

  // Runs an action, then reloads the lists. Shows the message if the rule says no.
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

  function openAdd() {
    setError("");
    setNotice("");
    setAdding(true);
  }

  async function createInvite(e) {
    e.preventDefault();
    setNotice("");
    await run(async () => {
      await api.createMemberInvite(form.email, form.role);
      setNotice(`Code created for ${form.email}. Send it to them. It works for 24 hours.`);
      setForm({ email: "", role: "staff" });
      setAdding(false); // only reached when it worked, so errors keep the dialog open
    });
  }

  // The same message the email contains, for pasting into WhatsApp and similar
  function inviteMessage(i) {
    return (
      `You've been invited to join ${business.name} on Fintra Expense as ${ROLE_LABELS[i.role]}.\n\n` +
      `1. Open ${window.location.origin}/signup and sign up using this email: ${i.email}\n` +
      `2. Choose "Join a business" and enter this code: ${i.code}\n\n` +
      `The code works only for ${i.email} and expires on ${new Date(i.expires_at).toLocaleString()}.`
    );
  }

  function copyMessage(i) {
    navigator.clipboard.writeText(inviteMessage(i));
    setNotice("Invitation message copied. Paste it into WhatsApp or an email.");
  }

  async function sendEmail(i) {
    setNotice("");
    setSendingId(i.id);
    await run(async () => {
      await api.sendMemberInvite(i.id);
      setNotice(`Invitation emailed to ${i.email}.`);
    });
    setSendingId(null);
  }

  return (
    <>
      <header className="page-head">
        <div>
          <h1>Team</h1>
          <p className="muted">{members.length} of {api.MAX_MEMBERS} members</p>
        </div>
        <button type="button" className="btn btn-primary" disabled={full} onClick={openAdd}>
          Add member
        </button>
      </header>

      {full && <p className="muted">Your team is full. Remove someone or cancel a waiting code first.</p>}
      {error && !adding && <p className="alert alert-error" role="alert">{error}</p>}
      {notice && <p className="alert alert-success" role="status">{notice}</p>}

      {invites.length > 0 && (
        <section className="card section">
          <h2>Waiting codes</h2>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr><th>Email</th><th>Role</th><th>Code</th><th>Expires</th><th /></tr>
              </thead>
              <tbody>
                {invites.map((i) => (
                  <tr key={i.id}>
                    <td data-label="Email">{i.email}</td>
                    <td data-label="Role">{ROLE_LABELS[i.role]}</td>
                    <td data-label="Code"><strong>{i.code}</strong></td>
                    <td data-label="Expires">{new Date(i.expires_at).toLocaleString()}</td>
                    <td data-label="" className="num">
                      <button type="button" className="btn btn-primary btn-sm"
                        disabled={sendingId === i.id} onClick={() => sendEmail(i)}>
                        {sendingId === i.id ? "Sending..." : "Send email"}
                      </button>{" "}
                      <button type="button" className="btn btn-secondary btn-sm" onClick={() => copyMessage(i)}>
                        Copy message
                      </button>{" "}
                      <button type="button" className="btn btn-danger btn-sm"
                        onClick={() => run(() => api.cancelMemberInvite(i.id))}>
                        Cancel
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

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

      <Dialog open={adding} title="Add a member" onClose={() => setAdding(false)}>
        <p className="muted">Enter their email and role. You get a code that only works for that email, for 24 hours.</p>
        {error && <p className="alert alert-error" role="alert">{error}</p>}
        <form onSubmit={createInvite}>
          <Field label="Email" id="m-email" type="email" value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })} required />
          <Field as="select" label="Role" id="m-role" value={form.role}
            onChange={(e) => setForm({ ...form, role: e.target.value })}>
            <option value="manager">Manager</option>
            <option value="finance">Finance</option>
            <option value="staff">Staff</option>
          </Field>
          <div className="form-actions">
            <button type="button" className="btn btn-secondary" onClick={() => setAdding(false)}>Cancel</button>
            <button type="submit" className="btn btn-primary">Create code</button>
          </div>
        </form>
      </Dialog>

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

// import { useCallback, useEffect, useState } from "react";
// import * as api from "../api";
// import { useAuth } from "../AuthContext";
// import Dialog from "../components/Dialog";
// import InviteCode from "../components/InviteCode";
// import { ROLE_LABELS } from "../utils";
// import Field from "../components/Field";

// export default function Team() {
//   const { user, membership, refresh } = useAuth();
//   const { business } = membership;
//   const [members, setMembers] = useState(null);
//   const [error, setError] = useState("");
//   const [removing, setRemoving] = useState(null); // the member we are about to remove
//   const [invites, setInvites] = useState([]);
//   const [form, setForm] = useState({ email: "", role: "staff" });
//   const [notice, setNotice] = useState("");
//   const [adding, setAdding] = useState(false);

//   const load = useCallback(async () => {
//     setMembers(await api.getMembers());
//     setInvites(await api.getMemberInvites());
//   }, []);

//   // const load = useCallback(() => api.getMembers(user).then(setMembers), [user]);
//   useEffect(() => { load(); }, [load]);

//   if (!members) return null;

//   // const full = members.length >= api.MAX_MEMBERS;
//   const full = members.length + invites.length >= api.MAX_MEMBERS;

//   // Runs an action, then reloads the list. Shows the message if the rule says no.
//   async function run(action) {
//     setError("");
//     try {
//       await action();
//       await load();
//       await refresh();
//     } catch (err) {
//       setError(err.message);
//     }
//   }
//   async function createInvite(e) {
//     e.preventDefault();
//     setNotice("");
//     await run(async () => {
//       await api.createMemberInvite(form.email, form.role);
//       setNotice(`Code created for ${form.email}. Send it to them. It works for 24 hours.`);
//       setForm({ email: "", role: "staff" });
//     });
//   }

//   function copyCode(code) {
//     navigator.clipboard.writeText(code);
//     setNotice("Code copied.");
//   }
//   async function createInvite(e) {
//     e.preventDefault();
//     setNotice("");
//     await run(async () => {
//       await api.createMemberInvite(form.email, form.role);
//       setNotice(`Code created for ${form.email}. Send it to them. It works for 24 hours.`);
//       setForm({ email: "", role: "staff" });
//       setAdding(false); // only reached when it worked, so errors keep the dialog open
//     });
//   }

//   return (
//     <>
//       <header className="page-head">
//         <div>
//           <h1>Team</h1>
//           <p className="muted">{members.length} of {api.MAX_MEMBERS} members</p>
//         </div>
//         <button type="button" className="btn btn-primary" disabled={full}
//           onClick={() => { setError(""); setAdding(true); }}>
//           Add member
//         </button>
//       </header>

//       {full && <p className="muted">Your team is full. Remove someone or cancel a waiting code first.</p>}
//       {error && !adding && <p className="alert alert-error" role="alert">{error}</p>}
//       {notice && <p className="alert alert-success" role="status">{notice}</p>}

//       {/* <section className="card form-card">
//         <h2>Add a member</h2>
//         <p className="muted">
//           {full
//             ? "Your team is full. Remove someone or cancel a waiting code first."
//             : "Enter their email and role. You get a code that only works for that email, for 24 hours."}
//         </p>
//         {notice && <p className="alert alert-success" role="status">{notice}</p>}
//         {!full && (
//           <form onSubmit={createInvite}>
//             <Field label="Email" id="m-email" type="email" value={form.email}
//               onChange={(e) => setForm({ ...form, email: e.target.value })} required />
//             <Field as="select" label="Role" id="m-role" value={form.role}
//               onChange={(e) => setForm({ ...form, role: e.target.value })}>
//               <option value="manager">Manager</option>
//               <option value="finance">Finance</option>
//               <option value="staff">Staff</option>
//             </Field>
//             <button type="submit" className="btn btn-primary">Create code</button>
//           </form>
//         )}
//       </section> */}

//       {invites.length > 0 && (
//         <section className="card section">
//           <h2>Waiting codes</h2>
//           <div className="table-wrap">
//             <table className="table">
//               <thead>
//                 <tr><th>Email</th><th>Role</th><th>Code</th><th>Expires</th><th /></tr>
//               </thead>
//               <tbody>
//                 {invites.map((i) => (
//                   <tr key={i.id}>
//                     <td data-label="Email">{i.email}</td>
//                     <td data-label="Role">{ROLE_LABELS[i.role]}</td>
//                     <td data-label="Code"><strong>{i.code}</strong></td>
//                     <td data-label="Expires">{new Date(i.expires_at).toLocaleString()}</td>
//                     <td data-label="" className="num">
//                       <button type="button" className="btn btn-secondary btn-sm" onClick={() => copyCode(i.code)}>Copy</button>{" "}
//                       <button type="button" className="btn btn-danger btn-sm"
//                         onClick={() => run(() => api.cancelMemberInvite(i.id))}>Cancel</button>
//                     </td>
//                   </tr>
//                 ))}
//               </tbody>
//             </table>
//           </div>
//         </section>
//       )}

//       <section className="card section">
//         <div className="table-wrap">
//           <table className="table">
//             <thead>
//               <tr><th>Name</th><th>Email</th><th>Role</th><th /></tr>
//             </thead>
//             <tbody>
//               {members.map((m) => {
//                 const you = m.id === user.id;
//                 return (
//                   <tr key={m.id}>
//                     <td data-label="Name">{m.name}{you && <span className="sub">You</span>}</td>
//                     <td data-label="Email">{m.email}</td>
//                     <td data-label="Role">
//                       {you ? (
//                         ROLE_LABELS[m.role]
//                       ) : (
//                         <select aria-label={`Role for ${m.name}`} value={m.role}
//                           onChange={(e) => run(() => api.changeRole(user, m.id, e.target.value))}>
//                           <option value="manager">Manager</option>
//                           <option value="finance">Finance</option>
//                           <option value="staff">Staff</option>
//                         </select>
//                       )}
//                     </td>
//                     <td data-label="" className="num">
//                       {!you && (
//                         <button type="button" className="btn btn-danger btn-sm" onClick={() => setRemoving(m)}>Remove</button>
//                       )}
//                     </td>
//                   </tr>
//                 );
//               })}
//             </tbody>
//           </table>
//         </div>
//       </section>

//       <Dialog open={adding} title="Add a member" onClose={() => setAdding(false)}>
//         <p className="muted">Enter their email and role. You get a code that only works for that email, for 24 hours.</p>
//         {error && <p className="alert alert-error" role="alert">{error}</p>}
//         <form onSubmit={createInvite}>
//           <Field label="Email" id="m-email" type="email" value={form.email}
//             onChange={(e) => setForm({ ...form, email: e.target.value })} required />
//           <Field as="select" label="Role" id="m-role" value={form.role}
//             onChange={(e) => setForm({ ...form, role: e.target.value })}>
//             <option value="manager">Manager</option>
//             <option value="finance">Finance</option>
//             <option value="staff">Staff</option>
//           </Field>
//           <div className="form-actions">
//             <button type="button" className="btn btn-secondary" onClick={() => setAdding(false)}>Cancel</button>
//             <button type="submit" className="btn btn-primary">Create code</button>
//           </div>
//         </form>
//       </Dialog>

//       <section className="card form-card">
//         <h2>What each role can do</h2>
//         <dl className="details">
//           <div><dt>Owner</dt><dd>Everything, including team and settings</dd></div>
//           <div><dt>Manager</dt><dd>Review expenses, mark paid, export</dd></div>
//           <div><dt>Finance</dt><dd>Review expenses, mark paid, export</dd></div>
//           <div><dt>Staff</dt><dd>Add expenses and see their own status</dd></div>
//         </dl>
//       </section>

//       <Dialog open={Boolean(removing)} title={removing ? `Remove ${removing.name}?` : ""} onClose={() => setRemoving(null)}>
//         <p className="muted">They lose access straight away. Their past expenses stay in your records.</p>
//         <div className="form-actions">
//           <button type="button" className="btn btn-secondary" onClick={() => setRemoving(null)}>Cancel</button>
//           <button type="button" className="btn btn-danger-solid"
//             onClick={() => { const who = removing; setRemoving(null); run(() => api.removeMember(user, who.id)); }}>
//             Remove member
//           </button>
//         </div>
//       </Dialog>
//     </>
//   );
// }
