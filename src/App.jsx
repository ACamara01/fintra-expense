import { BrowserRouter, Navigate, Outlet, Route, Routes } from "react-router-dom";
import { AuthProvider, useAuth } from "./AuthContext";
import AppShell from "./components/AppShell";
import { Forgot, Login, Signup } from "./pages/Auth";
import { CreateBusiness, JoinBusiness, Start } from "./pages/Onboarding";
import AllExpenses from "./pages/AllExpenses";
import Approvals from "./pages/Approvals";
import Dashboard from "./pages/Dashboard";
import ExpenseDetail from "./pages/ExpenseDetail";
import ExpenseForm from "./pages/ExpenseForm";
import MyExpenses from "./pages/MyExpenses";
import NotFound from "./pages/NotFound";
import Profile from "./pages/Profile";
import ResetPassword from "./pages/ResetPassword";
import Settings from "./pages/Settings";
import Team from "./pages/Team";
import "./App.css";

// Guards: they decide which screens a person is allowed to reach.

// Sign in, sign up and forgot password are only for people who are signed out
function PublicOnly() {
  const { user, loading } = useAuth();
  if (loading) return null;
  return user ? <Navigate to="/" replace /> : <Outlet />;
}

// Everything else needs a signed-in user
function RequireAuth() {
  const { user, loading } = useAuth();
  if (loading) return null;
  return user ? <Outlet /> : <Navigate to="/login" replace />;
}

// The main app needs a business. If there is none, go set one up.
function RequireBusiness() {
  const { membership, loading } = useAuth();
  if (loading) return null;
  return membership ? <AppShell /> : <Navigate to="/start" replace />;
}
// function RequireBusiness() {
//   const { membership } = useAuth();
//   return membership ? <AppShell /> : <Navigate to="/start" replace />;
// }

// Some pages are only for certain roles (for example, only the owner sees Team)
function RequireRole({ allow }) {
  const { membership } = useAuth();
  return allow.includes(membership.role) ? (
    <Outlet />
  ) : (
    <NotFound title="No access" message="Your role does not have access to this page." />
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/reset" element={<ResetPassword />} />

          <Route element={<PublicOnly />}>
            <Route path="/login" element={<Login />} />
            <Route path="/signup" element={<Signup />} />
            <Route path="/forgot" element={<Forgot />} />
          </Route>

          <Route element={<RequireAuth />}>
            <Route path="/start" element={<Start />} />
            <Route path="/start/create" element={<CreateBusiness />} />
            <Route path="/start/join" element={<JoinBusiness />} />

            <Route element={<RequireBusiness />}>
              <Route index element={<Dashboard />} />
              <Route path="new" element={<ExpenseForm />} />
              <Route path="my" element={<MyExpenses />} />
              <Route path="expenses/:id" element={<ExpenseDetail />} />
              <Route path="expenses/:id/edit" element={<ExpenseForm />} />
              <Route path="profile" element={<Profile />} />

              <Route element={<RequireRole allow={["owner", "manager", "finance"]} />}>
                <Route path="approvals" element={<Approvals />} />
                <Route path="expenses" element={<AllExpenses />} />
              </Route>

              <Route element={<RequireRole allow={["owner"]} />}>
                <Route path="team" element={<Team />} />
                <Route path="settings" element={<Settings />} />
              </Route>

              <Route path="*" element={<NotFound />} />
            </Route>
          </Route>
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}
