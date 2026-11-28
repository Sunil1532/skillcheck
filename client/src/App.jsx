import { useEffect, useState } from 'react';
import { Routes, Route, Navigate, Outlet, Link, useNavigate, useLocation } from 'react-router-dom';
import { api } from './api.js';
import Login from './pages/Login.jsx';
import Dashboard from './pages/Dashboard.jsx';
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
      <Route element={<RecruiterLayout />}>
        <Route path="/" element={<Dashboard />} />
        <Route path="/tests/:id/edit" element={<EditTest />} />
        <Route path="/tests/:id/results" element={<Results />} />
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

// Checks the login once, then shows the header + the current page.
// Not logged in -> goes to /login and comes back here after login.
function RecruiterLayout() {
  const [user, setUser] = useState(null);
  const [checking, setChecking] = useState(true);
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    api('/auth/me')
      .then(setUser)
      .catch(() => navigate('/login', { replace: true, state: { from: location.pathname } }))
      .finally(() => setChecking(false));
    // Only on first load: the cookie lasts 7 days
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function logout() {
    await api('/auth/logout', { method: 'POST' });
    navigate('/login', { replace: true });
  }

  if (checking || !user) return <p className="page muted">Loading…</p>;

  return (
    <>
      <header className="topbar">
        <Link to="/" className="brand">
          Skill<span>Check</span>
        </Link>
        <div className="topbar-right">
          <span className="muted">{user.email}</span>
          <button className="btn btn-ghost" onClick={logout}>Log out</button>
        </div>
      </header>
      <main className="page">
        <Outlet />
      </main>
    </>
  );
}
