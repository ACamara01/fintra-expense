import { useState } from "react";
import { NavLink, Outlet } from "react-router-dom";
import { useAuth } from "../AuthContext";
import { ROLE_LABELS, initials, isReviewer } from "../utils";

// The frame around every signed-in screen: sidebar on the left, page on the right.
export default function AppShell() {
  const { user, membership, signOut } = useAuth();
  const [open, setOpen] = useState(false); // is the mobile menu open?
  const { role, business } = membership;

  // Each role only sees the menu items it can use
  const items = [
    { to: "/", label: "Dashboard", end: true },
    { to: "/new", label: "New expense" },
    { to: "/my", label: "My expenses" },
    ...(isReviewer(role)
      ? [{ to: "/approvals", label: "Approvals" }, { to: "/expenses", label: "All expenses" }]
      : []),
    ...(role === "owner"
      ? [{ to: "/team", label: "Team" }, { to: "/settings", label: "Business settings" }]
      : []),
  ];

  return (
    <div className="shell">
      <div className="mobile-bar">
        <button type="button" className="icon-btn" aria-label="Open menu" aria-expanded={open} onClick={() => setOpen(true)}>
          <span className="burger" />
        </button>
        <span className="brand"><span className="logo-mark">AI</span> Expense AI</span>
      </div>

      {open && <div className="scrim" onClick={() => setOpen(false)} />}

      <aside className={"sidebar" + (open ? " open" : "")}>
        <div className="brand"><span className="logo-mark">AI</span>FintraExpense</div>
        <div className="business-name">{business.name}</div>

        <nav className="side-nav" aria-label="Main">
          {items.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) => "nav-link" + (isActive ? " active" : "")}
              onClick={() => setOpen(false)}
            >
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="side-user">
          <div className="avatar">{initials(user.name)}</div>
          <div className="who">
            <strong>{user.name}</strong>
            <span>{ROLE_LABELS[role]}</span>
          </div>
        </div>
        <div className="side-actions">
          <NavLink to="/profile" className="nav-link" onClick={() => setOpen(false)}>Profile</NavLink>
          <button type="button" className="nav-link" onClick={signOut}>Sign out</button>
        </div>
      </aside>

      <main className="content">
        <Outlet />
      </main>
    </div>
  );
}
