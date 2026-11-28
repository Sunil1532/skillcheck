import { useCallback, useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { api } from '../api.js';

// Progress is kept in the browser tab, so a page refresh doesn't lose answers
function loadProgress(shareId) {
  try {
    return JSON.parse(sessionStorage.getItem(`skillcheck-${shareId}`));
  } catch {
    return null;
  }
}
function saveProgress(shareId, value) {
  try {
    if (value) sessionStorage.setItem(`skillcheck-${shareId}`, JSON.stringify(value));
    else sessionStorage.removeItem(`skillcheck-${shareId}`);
  } catch {
    /* storage unavailable: the test still works, just without refresh recovery */
  }
}

export default function TakeTest() {
  const { shareId } = useParams();
  const [intro, setIntro] = useState(null);
  const [session, setSession] = useState(() => loadProgress(shareId)); // { startToken, questions, answers, deadline }
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [done, setDone] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(Date.now());
  const submitted = useRef(false);

  useEffect(() => {
    api(`/public/tests/${shareId}`).then(setIntro).catch((err) => setError(err.message));
  }, [shareId]);

  // Keep progress saved whenever an answer changes
  useEffect(() => {
    if (session) saveProgress(shareId, session);
  }, [shareId, session]);

  const submit = useCallback(async () => {
    if (!session || submitted.current) return;
    submitted.current = true;
    setBusy(true);
    setError('');
    try {
      const res = await api(`/public/tests/${shareId}/submit`, {
        method: 'POST',
        body: { startToken: session.startToken, answers: session.answers },
      });
      saveProgress(shareId, null);
      setSession(null);
      setDone(res.message);
    } catch (err) {
      submitted.current = false;
      setError(err.message);
      // Already submitted or session invalid: retrying won't help, so start over
      if (err.status === 400 || err.status === 409) {
        saveProgress(shareId, null);
        setSession(null);
      }
    } finally {
      setBusy(false);
    }
  }, [session, shareId]);

  // Countdown: tick every second, submit automatically when time runs out
  const secondsLeft = session ? Math.max(0, Math.round((session.deadline - now) / 1000)) : 0;
  useEffect(() => {
    if (!session) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [session]);
  useEffect(() => {
    if (session && secondsLeft === 0) submit();
  }, [session, secondsLeft, submit]);

  async function start(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const res = await api(`/public/tests/${shareId}/start`, { method: 'POST', body: { name, email } });
      setNow(Date.now());
      setSession({
        startToken: res.startToken,
        questions: res.questions,
        answers: res.questions.map(() => null),
        deadline: Date.now() + res.durationMinutes * 60 * 1000,
      });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  function choose(qi, oi) {
    setSession({ ...session, answers: session.answers.map((a, i) => (i === qi ? oi : a)) });
  }

  // ---------- screens ----------

  if (done) {
    return (
      <div className="center-screen">
        <div className="card narrow center">
          <h1>Submitted ✓</h1>
          <p>{done}</p>
          <p className="muted">The hiring team will contact you about next steps.</p>
        </div>
      </div>
    );
  }

  if (!intro) {
    return (
      <div className="center-screen">
        <div className="card narrow center">
          {error ? <><h1>Test unavailable</h1><p className="muted">{error}</p></> : <p className="muted">Loading…</p>}
        </div>
      </div>
    );
  }

  // Taking the test
  if (session) {
    const answered = session.answers.filter((a) => a !== null).length;
    const minutes = Math.floor(secondsLeft / 60);
    const seconds = String(secondsLeft % 60).padStart(2, '0');
    return (
      <div className="take">
        <header className="take-bar">
          <div className="strong">{intro.title}</div>
          <div className="muted">{answered}/{session.questions.length} answered</div>
          <div className={`timer ${secondsLeft < 60 ? 'low' : ''}`}>{minutes}:{seconds}</div>
        </header>
        <main className="page narrow-page">
          {session.questions.map((q, qi) => (
            <section className="card question" key={qi}>
              <h3>{qi + 1}. {q.text}</h3>
              {q.options.map((option, oi) => (
                <label className={`choice ${session.answers[qi] === oi ? 'selected' : ''}`} key={oi}>
                  <input type="radio" name={`q-${qi}`} checked={session.answers[qi] === oi} onChange={() => choose(qi, oi)} />
                  {option}
                </label>
              ))}
            </section>
          ))}
          {error && <p className="error">{error}</p>}
          <button className="btn btn-primary full" onClick={submit} disabled={busy}>
            {busy ? 'Submitting…' : 'Submit answers'}
          </button>
        </main>
      </div>
    );
  }

  // Intro + start form
  return (
    <div className="center-screen">
      <form className="card narrow" onSubmit={start}>
        <p className="muted small">Skill test · {intro.role}</p>
        <h1>{intro.title}</h1>
        {intro.description && <p>{intro.description}</p>}
        <ul className="facts">
          <li><b>{intro.questionCount}</b> multiple-choice questions</li>
          <li><b>{intro.durationMinutes} minutes</b>. The timer starts when you click Start, and answers are submitted automatically when time runs out</li>
          <li>One attempt per email address</li>
        </ul>
        <label>
          Full name
          <input value={name} onChange={(e) => setName(e.target.value)} required />
        </label>
        <label>
          Email
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </label>
        {error && <p className="error">{error}</p>}
        <button className="btn btn-primary full" disabled={busy}>{busy ? 'Starting…' : 'Start test'}</button>
        <p className="muted small center">Powered by SkillCheck</p>
      </form>
    </div>
  );
}
