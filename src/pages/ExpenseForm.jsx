import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import * as api from "../api";
import { useAuth } from "../AuthContext";
import Field from "../components/Field";

const today = new Date().toISOString().slice(0, 10); // YYYY-MM-DD

// One form for two jobs: adding a new expense, and editing a pending one (when the address has an id)
export default function ExpenseForm() {
  const { id } = useParams();
  const editing = Boolean(id);
  const { user, membership } = useAuth();
  const { business } = membership;
  const navigate = useNavigate();

  const [form, setForm] = useState({
    amount: "",
    category: business.categories[0],
    date: today,
    spent_by: "",
    description: "",
    receipt_name: "",
  });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  // When editing, load the expense and fill the form with it
  useEffect(() => {
    if (!editing) return;
    api.getExpense(user, id)
      .then((e) => {
        if (e.user_id !== user.id || e.status !== "pending") {
          navigate(`/expenses/${id}`, { replace: true }); // already reviewed, so it can't be edited
          return;
        }
        setForm({
          amount: e.amount, category: e.category, date: e.date,
          spent_by: e.spent_by === user.name ? "" : e.spent_by,
          description: e.description, receipt_name: e.receipt_name,
        });
      })
      .catch((err) => setError(err.message));
  }, [editing, id, user, navigate]);

  // One function for all the inputs: it uses each input's name
  const update = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  // For now we only keep the file name. Real upload comes with the database.
  function pickReceipt(e) {
    const file = e.target.files[0];
    if (file) setForm({ ...form, receipt_name: file.name });
  }

  async function submit(e) {
    e.preventDefault();
    setError("");
    setBusy(true);
    // If "Spent by" is empty, the person adding the expense is the one who spent it
    const data = { ...form, spent_by: form.spent_by.trim() || user.name };
    try {
      if (editing) {
        await api.updateExpense(user, id, data);
        navigate(`/expenses/${id}`, { state: { flash: "Changes saved." } });
      } else {
        await api.addExpense(user, data);
        navigate("/my", { state: { flash: "Expense submitted. It is now waiting for review." } });
      }
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <>
      <header className="page-head">
        <div>
          <h1>{editing ? "Edit expense" : "New expense"}</h1>
          <p className="muted">{editing ? "You can edit an expense until it is reviewed." : "Add the details and a photo of the receipt."}</p>
        </div>
      </header>

      <form className="card form-card" onSubmit={submit}>
        {error && <p className="alert alert-error" role="alert">{error}</p>}

        <div className="grid-2">
          <Field label={`Amount (${business.currency})`} id="amount" name="amount" type="number"
            min="0.01" step="any" inputMode="decimal" value={form.amount} onChange={update} required />
          <Field as="select" label="Category" id="category" name="category" value={form.category} onChange={update}>
            {[...new Set([...business.categories, form.category])].map((c) => <option key={c}>{c}</option>)}
          </Field>
        </div>

        <div className="grid-2">
          <Field label="Date" id="date" name="date" type="date" max={today} value={form.date} onChange={update} required />
          <Field label="Spent by (optional)" id="spent_by" name="spent_by" placeholder={user.name}
            hint="Leave empty if you spent it yourself." value={form.spent_by} onChange={update} />
        </div>

        <Field label="Description" id="description" name="description" placeholder="What was it for?"
          value={form.description} onChange={update} required />

        <div className="field">
          <span className="field-label">Receipt photo</span>
          <div className="receipt-actions">
            {/* capture opens the camera. The second button lets people pick a photo they already have. */}
            <label className="btn btn-secondary">
              Take photo
              <input className="visually-hidden" type="file" accept="image/*" capture="environment" onChange={pickReceipt} />
            </label>
            <label className="btn btn-secondary">
              Choose file
              <input className="visually-hidden" type="file" accept="image/*" onChange={pickReceipt} />
            </label>
          </div>
          <small className="hint">
            {form.receipt_name ? `Attached: ${form.receipt_name}. ` : ""}Photos will be compressed before upload.
          </small>
        </div>

        <div className="form-actions">
          <button type="button" className="btn btn-secondary" onClick={() => navigate(-1)}>Cancel</button>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {editing ? "Save changes" : "Submit expense"}
          </button>
        </div>
      </form>
    </>
  );
}
