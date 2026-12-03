import { useCallback, useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import * as api from "../api";
import { useAuth } from "../AuthContext";
import Dialog from "../components/Dialog";
import ReviewButtons from "../components/ReviewButtons";
import StatusBadge from "../components/StatusBadge";
import { formatDate, formatDateTime, formatMoney } from "../utils";
import NotFound from "./NotFound";

export default function ExpenseDetail() {
  const { id } = useParams();
  const { user, membership } = useAuth();
  const navigate = useNavigate();
  const flash = useLocation().state?.flash;
  const [expense, setExpense] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [error, setError] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [receipt, setReceipt] = useState(null); // null = loading, "" = no photo saved
  const [viewReceipt, setViewReceipt] = useState(false);

  const load = useCallback(
    () => api.getExpense(user, id).then(setExpense).catch((err) => setLoadError(err.message)),
    [user, id]
  );
  useEffect(() => { load(); }, [load]);

  // The receipt photo is loaded on its own, so the page shows up without waiting for the image
  useEffect(() => {
    api.getReceipt(id).then(setReceipt).catch(() => setReceipt(""));
  }, [id]);

  if (loadError) return <NotFound title="Expense not found" message={loadError} />;
  if (!expense) return null;

  // People can change or delete their own expense only while it is pending
  const editable = expense.user_id === user.id && expense.status === "pending";

  // The history shows who did what, and when
  const history = [
    { label: "Submitted", who: expense.submitted_by, when: expense.created_at },
    expense.reviewed_at && {
      label: expense.status === "rejected" ? "Rejected" : "Approved",
      who: expense.reviewed_by,
      when: expense.reviewed_at,
    },
    expense.paid_at && { label: "Paid", who: expense.paid_by, when: expense.paid_at },
  ].filter(Boolean);

  async function remove() {
    try {
      await api.deleteExpense(user, id);
      navigate("/my", { state: { flash: "Expense deleted." } });
    } catch (err) {
      setConfirmDelete(false);
      setError(err.message);
    }
  }

  return (
    <>
      <header className="page-head">
        <div>
          <h1>{expense.description}</h1>
          <p className="muted">{expense.category}</p>
        </div>
        <button type="button" className="btn btn-secondary" onClick={() => navigate(-1)}>Back</button>
      </header>

      {flash && <p className="alert alert-success" role="status">{flash}</p>}
      {error && <p className="alert alert-error" role="alert">{error}</p>}
      {expense.status === "rejected" && (
        <p className="alert alert-error">Rejected by {expense.reviewed_by}: {expense.reject_reason}</p>
      )}

      <section className="card form-card">
        <div className="detail-top">
          <strong className="amount">{formatMoney(expense.amount, membership.business.currency)}</strong>
          <StatusBadge status={expense.status} />
        </div>
        <dl className="details">
          <div><dt>Date</dt><dd>{formatDate(expense.date)}</dd></div>
          <div><dt>Spent by</dt><dd>{expense.spent_by}</dd></div>
          <div><dt>Added by</dt><dd>{expense.submitted_by}</dd></div>
        </dl>

        <div className="actions-row">
          <ReviewButtons expense={expense} onChanged={load} onError={setError} />
          {editable && (
            <>
              <Link to={`/expenses/${expense.id}/edit`} className="btn btn-secondary btn-sm">Edit</Link>
              <button type="button" className="btn btn-danger btn-sm" onClick={() => setConfirmDelete(true)}>Delete</button>
            </>
          )}
        </div>
      </section>

      <section className="card form-card">
        <h2>Receipt</h2>
        {receipt === null ? (
          <p className="muted">Loading…</p>
        ) : receipt ? (
          <>
            <button type="button" className="receipt-thumb" onClick={() => setViewReceipt(true)}
              aria-label="View receipt full size">
              <img src={receipt} alt={`Receipt for ${expense.description}`} />
            </button>
            <div className="actions-row">
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setViewReceipt(true)}>View full size</button>
              <a className="btn btn-secondary btn-sm" href={receipt} download={expense.receipt_name || "receipt.jpg"}>Download</a>
            </div>
          </>
        ) : (
          <p className="muted">
            {expense.receipt_name ? `${expense.receipt_name} was attached, but no image was saved.` : "No receipt attached."}
            {editable && " You can add a photo by editing this expense."}
          </p>
        )}
      </section>

      <section className="card form-card">
        <h2>History</h2>
        <ol className="timeline">
          {history.map((h) => (
            <li key={h.label}>
              <strong>{h.label}</strong> by {h.who}
              <span className="sub">{formatDateTime(h.when)}</span>
            </li>
          ))}
        </ol>
      </section>

      <Dialog open={confirmDelete} title="Delete this expense?" onClose={() => setConfirmDelete(false)}>
        <p className="muted">This cannot be undone.</p>
        <div className="form-actions">
          <button type="button" className="btn btn-secondary" onClick={() => setConfirmDelete(false)}>Cancel</button>
          <button type="button" className="btn btn-danger-solid" onClick={remove}>Delete expense</button>
        </div>
      </Dialog>

      <Dialog open={viewReceipt} title="Receipt" onClose={() => setViewReceipt(false)}>
        {receipt && <img className="receipt-full" src={receipt} alt={`Receipt for ${expense.description}`} />}
        <div className="form-actions">
          <button type="button" className="btn btn-secondary" onClick={() => setViewReceipt(false)}>Close</button>
        </div>
      </Dialog>
    </>
  );
}