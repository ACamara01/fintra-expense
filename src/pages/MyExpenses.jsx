import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import * as api from "../api";
import { useAuth } from "../AuthContext";
import ExpenseTable from "../components/ExpenseTable";

const FILTERS = ["all", "pending", "approved", "rejected", "paid"];

export default function MyExpenses() {
  const { user, membership } = useAuth();
  const flash = useLocation().state?.flash; // message sent from the New expense screen
  const [expenses, setExpenses] = useState(null);
  const [filter, setFilter] = useState("all");

  useEffect(() => {
    api.getMyExpenses(user).then(setExpenses);
  }, [user]);

  if (!expenses) return null;

  const count = (f) => (f === "all" ? expenses.length : expenses.filter((e) => e.status === f).length);
  const shown = filter === "all" ? expenses : expenses.filter((e) => e.status === filter);

  return (
    <>
      <header className="page-head">
        <div>
          <h1>My expenses</h1>
          <p className="muted">Check whether the expenses you added have been approved.</p>
        </div>
        <Link to="/new" className="btn btn-primary desktop-only">New expense</Link>
      </header>

      {flash && <p className="alert alert-success" role="status">{flash}</p>}

      <div className="chips" role="group" aria-label="Filter by status">
        {FILTERS.map((f) => (
          <button key={f} type="button" className={"chip" + (filter === f ? " active" : "")}
            aria-pressed={filter === f} onClick={() => setFilter(f)}>
            {f[0].toUpperCase() + f.slice(1)} ({count(f)})
          </button>
        ))}
      </div>

      <section className="card section">
        {shown.length === 0 ? (
          <div className="empty">
            <p><strong>{expenses.length === 0 ? "No expenses yet" : "Nothing here"}</strong></p>
            <p className="muted">
              {expenses.length === 0 ? "Expenses you add will appear here with their status." : "No expenses match this filter."}
            </p>
          </div>
        ) : (
          <ExpenseTable expenses={shown} currency={membership.business.currency} />
        )}
      </section>
    </>
  );
}
