import { useCallback, useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { api, LETTERS } from '../api.js';
import { Logo } from '../App.jsx';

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
  // session = { startToken, questions, answers, deadline, current }
  const [session, setSession] = useState(() => loadProgress(shareId));
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [done, setDone] = useState(false);
  const [confirming, setConfirming] = useState(false);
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
      await api(`/public/tests/${shareId}/submit`, {
        method: 'POST',
        body: { startToken: session.startToken, answers: session.answers },
      });
      saveProgress(shareId, null);
      setSession(null);
      setDone(true);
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
        current: 0,
      });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const choose = (qi, oi) =>
    setSession({ ...session, answers: session.answers.map((a, i) => (i === qi ? oi : a)) });
  const goTo = (qi) => {
    setConfirming(false);
    setSession({ ...session, current: qi });
  };

  // ---------- screens ----------

  if (done) {
    return (
      <div className="candidate-center">
        <div className="panel message-card">
          <span className="bubble bubble-marked bubble-big" aria-hidden="true">✓</span>
          <h1>Answers submitted</h1>
          <p className="muted">Thank you. The hiring team has your result and will contact you about next steps.</p>
          <p className="muted small">You can close this tab now.</p>
        </div>
      </div>
    );
  }

  if (!intro) {
    return (
      <div className="candidate-center">
        <div className="panel message-card">
          {error ? (
            <>
              <h1>This test isn't available</h1>
              <p className="muted">The link may be wrong, or the hiring team has closed the test. Check the link you were sent.</p>
            </>
          ) : (
            <p className="muted">Loading test…</p>
          )}
        </div>
      </div>
    );
  }

  // Taking the test: one question at a time, with a question map on the side
  if (session) {
    const { questions, answers } = session;
    const current = Math.min(session.current ?? 0, questions.length - 1);
    const q = questions[current];
    const answered = answers.filter((a) => a !== null).length;
    const unanswered = questions.length - answered;
    const minutes = Math.floor(secondsLeft / 60);
    const seconds = String(secondsLeft % 60).padStart(2, '0');
    const isLast = current === questions.length - 1;

    return (
      <div className="exam">
        <header className="exam-bar">
          <Logo />
          <span className="exam-title">{intro.title}</span>
          <span className={`timer ${secondsLeft < 60 ? 'timer-low' : ''}`} aria-live="off">
            {minutes}:{seconds} left
          </span>
        </header>
        <div className="progress" aria-hidden="true">
          <span style={{ width: `${(answered / questions.length) * 100}%` }} />
        </div>

        <div className="exam-body">
          <main className="exam-main">
            <p className="muted">Question {current + 1} of {questions.length}</p>
            <h1 className="exam-question">{q.text}</h1>
            <div className="choices" role="radiogroup" aria-label={`Question ${current + 1}`}>
              {q.options.map((option, oi) => {
                const selected = answers[current] === oi;
                return (
                  <button key={oi} type="button" role="radio" aria-checked={selected}
                    className={`choice ${selected ? 'choice-selected' : ''}`} onClick={() => choose(current, oi)}>
                    <span className={`bubble ${selected ? 'bubble-marked' : ''}`}>{LETTERS[oi]}</span>
                    <span>{option}</span>
                  </button>
                );
              })}
            </div>
            <div className="exam-nav">
              <button className="btn" onClick={() => goTo(current - 1)} disabled={current === 0}>Previous</button>
              {isLast ? (
                <button className="btn btn-primary" onClick={() => setConfirming(true)}>Finish</button>
              ) : (
                <button className="btn btn-primary" onClick={() => goTo(current + 1)}>Next question</button>
              )}
            </div>
          </main>

          <aside className="exam-side panel">
            <h2>Your answers</h2>
            <p className="muted small">{answered} of {questions.length} answered. Select a number to jump to it.</p>
            <div className="qmap">
              {questions.map((_, qi) => (
                <button key={qi} onClick={() => goTo(qi)}
                  className={`qmap-cell ${answers[qi] !== null ? 'qmap-done' : ''} ${qi === current ? 'qmap-current' : ''}`}
                  aria-label={`Question ${qi + 1}${answers[qi] !== null ? ', answered' : ''}`}>
                  {qi + 1}
                </button>
              ))}
            </div>

            {confirming ? (
              <div className="confirm">
                <p>
                  {unanswered > 0
                    ? `${unanswered} question${unanswered === 1 ? ' is' : 's are'} unanswered and will score zero. Submit anyway?`
                    : 'Submit your answers? You cannot change them afterwards.'}
                </p>
                <button className="btn btn-primary btn-block" onClick={submit} disabled={busy}>
                  {busy ? 'Submitting…' : 'Submit answers'}
                </button>
                <button className="btn btn-ghost btn-block" onClick={() => setConfirming(false)}>Keep working</button>
              </div>
            ) : (
              <button className="btn btn-block" onClick={() => setConfirming(true)}>Submit test</button>
            )}
            {error && <p className="alert alert-error">{error}</p>}
          </aside>
        </div>
      </div>
    );
  }

  // Intro + start form
  return (
    <div className="split split-candidate">
      <section className="split-art">
        <Logo light />
        <div className="split-copy">
          <p className="art-kicker">Skill test for {intro.role}</p>
          <h1>{intro.title}</h1>
          {intro.description && <p>{intro.description}</p>}
        </div>
        <dl className="facts">
          <div><dt>{intro.questionCount}</dt><dd>multiple-choice questions</dd></div>
          <div><dt>{intro.durationMinutes} min</dt><dd>time limit, starts when you begin</dd></div>
          <div><dt>1</dt><dd>attempt per email address</dd></div>
        </dl>
      </section>

      <section className="split-form">
        <form className="form-panel" onSubmit={start}>
          <h2>Before you begin</h2>
          <p className="muted">
            Find a quiet place. Answers are submitted automatically when the timer reaches zero.
          </p>
          <label>
            Full name
            <input value={name} onChange={(e) => setName(e.target.value)} required autoComplete="name" />
          </label>
          <label>
            Email
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />
          </label>
          {error && <p className="alert alert-error">{error}</p>}
          <button className="btn btn-primary btn-block" disabled={busy}>{busy ? 'Starting…' : 'Start the test'}</button>
        </form>
      </section>
    </div>
  );
}
