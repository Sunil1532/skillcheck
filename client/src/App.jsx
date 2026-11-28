import { useEffect, useState } from 'react';
import { Routes, Route, Navigate, Outlet, NavLink, Link, useNavigate, useLocation } from 'react-router-dom';
import { api } from './api.js';
import Login from './pages/Login.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Connect from './pages/Connect.jsx';
import EditTest from './pages/EditTest.jsx';
import Results from './pages/Results.jsx';
import TakeTest from './pages/TakeTest.jsx';

export default function App() {
  return (
    <Routes>
      {/* Public pages */}
      <Route path="/login" element={<Login />} />
      <Route path="/t/:shareId" element={<TakeTest />} />

      {/* Recruiter pages: only shown when logged in */}
      <Route element={<AppShell />}>
        <Route path="/" element={<Dashboard />} />
        <Route path="/connect" element={<Connect />} />
        <Route path="/tests/:id/edit" element={<EditTest />} />
        <Route path="/tests/:id/results" element={<Results />} />
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export function Logo({ light = false }) {
  return (
    <span className={`logo ${light ? 'logo-light' : ''}`}>
      <span className="logo-mark" aria-hidden="true">
        <i />
        <i className="filled" />
      </span>
      SkillCheck
    </span>
  );
}

// Checks the login once, then shows the sidebar + the current page.
// Not logged in -> goes to /login and comes back here after login.
function AppShell() {
  const [user, setUser] = useState(null);
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    api('/auth/me')
      .then(setUser)
      .catch(() => navigate('/login', { replace: true, state: { from: location.pathname } }));
    // Only on first load: the cookie lasts 7 days
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function logout() {
    await api('/auth/logout', { method: 'POST' });
    navigate('/login', { replace: true });
  }

  if (!user) return <div className="boot">Loading SkillCheck…</div>;

  return (
    <div className="shell">
      <aside className="sidebar">
        <Link to="/" className="sidebar-brand">
          <Logo light />
        </Link>
        <nav className="sidebar-nav">
          <NavLink to="/" end>
            <span className="nav-icon" aria-hidden="true">▤</span> Tests
          </NavLink>
          <NavLink to="/connect">
            <span className="nav-icon" aria-hidden="true">⇄</span> Connect Claude
          </NavLink>
        </nav>
        <div className="sidebar-foot">
          <div className="sidebar-user" title={user.email}>{user.email}</div>
          <button className="btn btn-sidebar" onClick={logout}>Log out</button>
        </div>
      </aside>
      <main className="main">
        <Outlet />
      </main>
    </div>
  );
}
