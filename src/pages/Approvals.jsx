import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import * as api from "../api";
import { useAuth } from "../AuthContext";
import ReviewButtons from "../components/ReviewButtons";
import { formatDate, formatMoney } from "../utils";

const TABS = [
  { key: "pending", label: "To review" },
  { key: "approved", label: "To pay" },
  { key: "rejected", label: "Rejected" },
  { key: "paid", label: "Paid" },
];
const EMPTY = {
  pending: "Nothing is waiting for review.",
  approved: "No approved expenses are waiting for payment.",
  rejected: "No rejected expenses.",
  paid: "No paid expenses yet.",
};

export default function Approvals() {
  const { user, membership } = useAuth();
  const { currency } = membership.business;
  const [expenses, setExpenses] = useState(null);
  const [tab, setTab] = useState("pending");
  const [error, setError] = useState("");

  const load = useCallback(() => api.getAllExpenses(user).then(setExpenses), [user]);
  useEffect(() => { load(); }, [load]);

  if (!expenses) return null;

  const inTab = (key) => expenses.filter((e) => e.status === key);
  // Oldest first for the review queue, so nothing waits forever
  const list = tab === "pending" ? [...inTab(tab)].reverse() : inTab(tab);

  return (
    <>
      <header className="page-head">
        <div>
          <h1>Approvals</h1>
          <p className="muted">Review expenses, then mark approved ones as paid.</p>
        </div>
      </header>

      {error && <p className="alert alert-error" role="alert">{error}</p>}

      <div className="chips" role="group" aria-label="Filter by status">
        {TABS.map((t) => (
          <button key={t.key} type="button" className={"chip" + (tab === t.key ? " active" : "")}
            aria-pressed={tab === t.key} onClick={() => { setTab(t.key); setError(""); }}>
            {t.label} ({inTab(t.key).length})
          </button>
        ))}
      </div>

      {list.length === 0 ? (
        <div className="card empty"><p className="muted">{EMPTY[tab]}</p></div>
      ) : (
        <ul className="queue">
          {list.map((e) => (
            <li key={e.id} className="card queue-item">
              <div className="q-main">
                <Link to={`/expenses/${e.id}`} className="row-link">{e.description}</Link>
                <span className="sub">{e.category}</span>
                <span className="sub">Spent by {e.spent_by} on {formatDate(e.date)}</span>
                {e.spent_by !== e.submitted_by && <span className="sub">Added by {e.submitted_by}</span>}
                {e.status === "rejected" && <span className="sub">Reason: {e.reject_reason}</span>}
              </div>
              <strong className="q-amount">{formatMoney(e.amount, currency)}</strong>
              <div className="q-actions">
                <ReviewButtons expense={e} onChanged={load} onError={setError} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
