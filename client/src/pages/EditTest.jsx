import { useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { api, LETTERS } from '../api.js';
import { Logo } from '../App.jsx';

// The answer sheet drawn on the left panel: which option is marked on each row
const SHEET = [1, 3, 0, 2, 1];

export default function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await api('/auth/login', { method: 'POST', body: { email, password } });
      // Go back to the page they wanted, or the dashboard
      navigate(location.state?.from || '/', { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="split">
      <section className="split-art">
        <Logo light />
        <div className="split-copy">
          <h1>Screening tests your Claude writes. We host, time and score them.</h1>
          <p>
            Ask Claude for a test in plain words. It lands here as a draft. You check it, publish it and
            share one link. Every candidate is scored the moment they submit.
          </p>
        </div>
        <div className="sheet" aria-hidden="true">
          {SHEET.map((marked, row) => (
            <div className="sheet-row" key={row}>
              <span className="sheet-num">{row + 1}</span>
              {LETTERS.slice(0, 4).map((letter, i) => (
                <span key={letter} className={`bubble ${i === marked ? 'bubble-marked' : ''}`}>{letter}</span>
              ))}
            </div>
          ))}
          <div className="sheet-score">
            <span>Score</span>
            <strong>82%</strong>
          </div>
        </div>
      </section>

      <section className="split-form">
        <form className="form-panel" onSubmit={handleSubmit}>
          <h2>Sign in</h2>
          <p className="muted">Recruiter workspace</p>

          <label>
            Email
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus autoComplete="username" />
          </label>
          <label>
            Password
            <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required autoComplete="current-password" />
          </label>

          {error && <p className="alert alert-error">{error}</p>}

          <button className="btn btn-primary btn-block" disabled={busy}>
            {busy ? 'Signing in…' : 'Sign in'}
          </button>
        </form>
      </section>
    </div>
  );
}
