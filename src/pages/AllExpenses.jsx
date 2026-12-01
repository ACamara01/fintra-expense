import { useEffect, useState } from "react";
import * as api from "../api";
import { useAuth } from "../AuthContext";
import ExpenseTable from "../components/ExpenseTable";
import Field from "../components/Field";
import { downloadCsv, formatDateTime, formatMoney } from "../utils";

const emptyFilters = { search: "", status: "all", category: "all", from: "", to: "" };

export default function AllExpenses() {
  const { user, membership } = useAuth();
  const { business } = membership;
  const [expenses, setExpenses] = useState(null);
  const [filters, setFilters] = useState(emptyFilters);
  const [showFilters, setShowFilters] = useState(false); // on phones the filters start folded

  useEffect(() => { api.getAllExpenses(user).then(setExpenses); }, [user]);

  if (!expenses) return null;

  const update = (e) => setFilters({ ...filters, [e.target.name]: e.target.value });
  const filtering = JSON.stringify(filters) !== JSON.stringify(emptyFilters);

  // Keep only the expenses that match every filter
  const shown = expenses.filter((e) => {
    const text = `${e.description} ${e.spent_by} ${e.submitted_by}`.toLowerCase();
    return (
      (!filters.search || text.includes(filters.search.toLowerCase())) &&
      (filters.status === "all" || e.status === filters.status) &&
      (filters.category === "all" || e.category === filters.category) &&
      (!filters.from || e.date >= filters.from) &&
      (!filters.to || e.date <= filters.to)
    );
  });
  const total = shown.filter((e) => e.status !== "rejected").reduce((sum, e) => sum + e.amount, 0);

  // Categories from the settings, plus any older ones still used by expenses
  const categories = [...new Set([...business.categories, ...expenses.map((e) => e.category)])];

  function exportCsv() {
    const header = ["Date", "Description", "Category", "Amount", "Currency", "Spent by", "Added by", "Status",
      "Reviewed by", "Reviewed at", "Paid by", "Paid at", "Reject reason"];
    const rows = shown.map((e) => [
      e.date, e.description, e.category, e.amount, business.currency, e.spent_by, e.submitted_by, e.status,
      e.reviewed_by || "", e.reviewed_at ? formatDateTime(e.reviewed_at) : "",
      e.paid_by || "", e.paid_at ? formatDateTime(e.paid_at) : "", e.reject_reason || "",
    ]);
    downloadCsv(`expenses-${new Date().toISOString().slice(0, 10)}.csv`, [header, ...rows]);
  }

  return (
    <>
      <header className="page-head">
        <div>
          <h1>All expenses</h1>
          <p className="muted">Search, filter and export your business expenses.</p>
        </div>
        <button type="button" className="btn btn-primary" onClick={exportCsv} disabled={shown.length === 0}>
          Export CSV
        </button>
      </header>

      <button type="button" className="btn btn-secondary btn-block mobile-only" aria-expanded={showFilters}
        onClick={() => setShowFilters(!showFilters)}>
        {showFilters ? "Hide filters" : "Filters"}{filtering ? " (on)" : ""}
      </button>

      <section className={"card filters" + (showFilters ? " open" : "")}>
        <Field label="Search" id="search" name="search" placeholder="Description or person"
          value={filters.search} onChange={update} />
        <Field as="select" label="Status" id="status" name="status" value={filters.status} onChange={update}>
          <option value="all">All statuses</option>
          <option value="pending">Pending</option>
          <option value="approved">Approved</option>
          <option value="rejected">Rejected</option>
          <option value="paid">Paid</option>
        </Field>
        <Field as="select" label="Category" id="category" name="category" value={filters.category} onChange={update}>
          <option value="all">All categories</option>
          {categories.map((c) => <option key={c}>{c}</option>)}
        </Field>
        <Field label="From" id="from" name="from" type="date" value={filters.from} onChange={update} />
        <Field label="To" id="to" name="to" type="date" value={filters.to} onChange={update} />
      </section>

      <div className="summary">
        <span>{shown.length} {shown.length === 1 ? "expense" : "expenses"}</span>
        <span>Total excluding rejected: <strong>{formatMoney(total, business.currency)}</strong></span>
        {filtering && <button type="button" className="link-btn" onClick={() => setFilters(emptyFilters)}>Clear filters</button>}
      </div>

      <section className="card section">
        {shown.length === 0 ? (
          <div className="empty"><p className="muted">No expenses match these filters.</p></div>
        ) : (
          <ExpenseTable expenses={shown} currency={business.currency} showPerson />
        )}
      </section>
    </>
  );
}
