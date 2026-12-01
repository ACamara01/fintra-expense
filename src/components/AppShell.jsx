import { useState } from "react";
import { NavLink, Outlet } from "react-router-dom";
import { useAuth } from "../AuthContext";
import { ROLE_LABELS, initials, isReviewer } from "../utils";
import Icon from "./Icon";

// The frame around every signed-in screen.
// Desktop: sidebar on the left. Phone: bottom bar, and "More" opens the full menu.
export default function AppShell() {
  const { user, membership, signOut } = useAuth();
  const [open, setOpen] = useState(false); // is the full menu showing on a phone?
  const { role, business } = membership;

  // The full menu. Each role only sees what it can use.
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

  // The bottom bar on phones: the things people use every day
  const tabs = [
    { to: "/", label: "Home", icon: "home", end: true },
    { to: "/new", label: "New", icon: "plus", add: true },
    { to: "/my", label: "Expenses", icon: "list" },
    ...(isReviewer(role) ? [{ to: "/approvals", label: "Approvals", icon: "check" }] : []),
  ];

  return (
    <div className="shell">
      <div className="mobile-bar">
        <span className="brand"><span className="logo-mark">FE</span> Fintra Expense</span>
        <span className="mobile-biz">{business.name}</span>
      </div>

      {open && <div className="scrim" onClick={() => setOpen(false)} />}

      <aside className={"sidebar" + (open ? " open" : "")}>
        <div className="sidebar-top">
          <div className="brand"><span className="logo-mark">FE</span> Fintra Expense</div>
          <button type="button" className="close-btn" aria-label="Close menu" onClick={() => setOpen(false)}>Close</button>
        </div>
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

      <nav className="tabbar" aria-label="Quick links">
        {tabs.map((t) => (
          <NavLink
            key={t.to}
            to={t.to}
            end={t.end}
            className={({ isActive }) => "tab" + (t.add ? " tab-add" : "") + (isActive ? " active" : "")}
          >
            <Icon name={t.icon} />
            <span>{t.label}</span>
          </NavLink>
        ))}
        <button type="button" className={"tab" + (open ? " active" : "")} aria-expanded={open} onClick={() => setOpen(true)}>
          <Icon name="menu" />
          <span>More</span>
        </button>
      </nav>
    </div>
  );
}
