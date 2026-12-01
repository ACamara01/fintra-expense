import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import * as api from "../api";
import { useAuth } from "../AuthContext";
import ExpenseTable from "../components/ExpenseTable";
import InviteCode from "../components/InviteCode";
import { formatMoney, isReviewer } from "../utils";

export default function Dashboard() {
  const { user, membership } = useAuth();
  const { role, business } = membership;
  const reviewer = isReviewer(role);
  const [expenses, setExpenses] = useState(null);
  const [seats, setSeats] = useState(null); // how many people are in the business (owner only)

  useEffect(() => {
    if (role === "owner") api.getMembers(user).then((m) => setSeats(m.length));
  }, [user, role]);

  // Reviewers see the whole business. Staff see only their own expenses.
  useEffect(() => {
    (reviewer ? api.getAllExpenses(user) : api.getMyExpenses(user)).then(setExpenses);
  }, [user, reviewer]);

  if (!expenses) return null;

  const total = (list) => list.reduce((sum, e) => sum + e.amount, 0);
  const withStatus = (status) => expenses.filter((e) => e.status === status);
  const money = (n) => formatMoney(n, business.currency);
  const thisMonth = new Date().toISOString().slice(0, 7); // like 2026-11
  const approvedThisMonth = expenses.filter(
    (e) => ["approved", "paid"].includes(e.status) && e.date.startsWith(thisMonth)
  );

  const cards = reviewer
    ? [
        { label: "Waiting for review", value: withStatus("pending").length, note: money(total(withStatus("pending"))), to: "/approvals" },
        { label: "Approved, not yet paid", value: withStatus("approved").length, note: money(total(withStatus("approved"))), to: "/approvals" },
        { label: "Approved this month", value: money(total(approvedThisMonth)), note: `${approvedThisMonth.length} expenses` },
      ]
    : [
        { label: "Pending", value: withStatus("pending").length, note: money(total(withStatus("pending"))) },
        { label: "Approved", value: withStatus("approved").length + withStatus("paid").length, note: money(total([...withStatus("approved"), ...withStatus("paid")])) },
        { label: "Rejected", value: withStatus("rejected").length, note: money(total(withStatus("rejected"))) },
      ];

  return (
    <>
      <header className="page-head">
        <div>
          <h1>Dashboard</h1>
          <p className="muted">{business.name}</p>
        </div>
        <Link to="/new" className="btn btn-primary desktop-only">New expense</Link>
      </header>
{/* 
      {role === "owner" && seats !== null && (
        <section className="card invite-card">
          <div>
            <h2>Invite your team</h2>
            <p className="muted">
              {seats} of {api.MAX_MEMBERS} seats used. Share this code. After signing up, people choose
              Join a business and enter it.
            </p>
          </div>
          <InviteCode code={business.invite_code} />
        </section>
      )} */}

      <div className="stats">
        {cards.map((c) => (
          <div className="card stat" key={c.label}>
            <span className="stat-label">{c.label}</span>
            <strong className="stat-value">{c.value}</strong>
            <span className="muted">{c.note}</span>
            {c.to && <Link to={c.to} className="stat-link">Open</Link>}
          </div>
        ))}
      </div>

      <section className="card section">
        <div className="section-head">
          <h2>Recent expenses</h2>
          <Link to={reviewer ? "/expenses" : "/my"}>View all</Link>
        </div>
        {expenses.length === 0 ? (
          <div className="empty">
            <p><strong>No expenses yet</strong></p>
            <p className="muted">Add your first expense and it will show up here.</p>
            <Link to="/new" className="btn btn-secondary">Add expense</Link>
          </div>
        ) : (
          <ExpenseTable expenses={expenses.slice(0, 5)} currency={business.currency} showPerson={reviewer} />
        )}
      </section>
    </>
  );
}
