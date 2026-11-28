import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, timeAgo } from '../api.js';
import CopyButton from '../components/CopyButton.jsx';

const SAMPLE_REQUEST =
  'Create a 10-question screening test in SkillCheck for a Junior Accountant. ' +
  'Cover bank reconciliation, journal entries and GST basics. 15 minutes, pass mark 70%.';

export default function Dashboard() {
  const [tests, setTests] = useState(null);
  const [overview, setOverview] = useState(null);
  const [error, setError] = useState('');

  // Load now, then every 5 seconds, so a test Claude just created
  // and new candidate submissions appear without pressing refresh.
  useEffect(() => {
    let active = true;
    const load = () =>
      Promise.all([api('/tests'), api('/overview')])
        .then(([t, o]) => {
          if (!active) return;
          setTests(t);
          setOverview(o);
          setError(''); // clear a temporary error once the server answers again
        })
        .catch((err) => active && setError(err.message));
    load();
    const timer = setInterval(load, 5000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  if (!tests || !overview) {
    return error ? <p className="alert alert-error">{error}</p> : <p className="muted">Loading your tests…</p>;
  }

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <h1>Tests</h1>
          <p className="muted">New tests from Claude arrive here as drafts. Review, publish, share.</p>
        </div>
        <Link className="btn btn-primary" to="/connect">Create a test with Claude</Link>
      </header>

      {error && <p className="alert alert-error">{error}</p>}

      <section className="metrics" aria-label="Summary">
        <Metric value={overview.testCount} label="Tests" />
        <Metric value={overview.liveCount} label="Live for candidates" />
        <Metric value={overview.candidateCount} label="Candidates scored" />
        <Metric value={overview.passRate === null ? '–' : `${overview.passRate}%`} label="Pass rate" />
      </section>

      {tests.length === 0 ? (
        <EmptyState />
      ) : (
        <div className="dash-grid">
          <section className="panel">
            <div className="panel-head">
              <h2>Your tests</h2>
              <span className="muted">{tests.length} total</span>
            </div>
            <ul className="test-list">
              {tests.map((t) => (
                <li key={t.id} className="test-row">
                  <div className="test-main">
                    <div className="test-title-line">
                      <Link to={`/tests/${t.id}/edit`} className="test-title">{t.title}</Link>
                      <StatusPill status={t.status} />
                    </div>
                    <div className="test-meta">
                      <span>{t.role}</span>
                      <span>{t.questionCount} questions</span>
                      <span>{t.durationMinutes} min</span>
                      <span>Pass mark {t.passPercent}%</span>
                    </div>
                  </div>
                  <div className="test-stats">
                    <div>
                      <strong>{t.attemptCount}</strong>
                      <span>candidates</span>
                    </div>
                    <div>
                      <strong>{t.avgPercent === null ? '–' : `${t.avgPercent}%`}</strong>
                      <span>avg score</span>
                    </div>
                  </div>
                  <div className="test-actions">
                    <Link className="btn" to={`/tests/${t.id}/edit`}>{t.status === 'draft' ? 'Review' : 'Edit'}</Link>
                    <Link className="btn" to={`/tests/${t.id}/results`}>Results</Link>
                    {t.status === 'published' && (
                      <CopyButton value={t.shareUrl} label="Copy candidate link" copiedLabel="Link copied" />
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </section>

          <aside className="panel">
            <div className="panel-head">
              <h2>Latest candidates</h2>
            </div>
            {overview.recent.length === 0 ? (
              <p className="muted panel-pad">
                No submissions yet. Publish a test and share its candidate link to start receiving scores.
              </p>
            ) : (
              <ul className="feed">
                {overview.recent.map((a) => (
                  <li key={a.id}>
                    <Link to={a.testId ? `/tests/${a.testId}/results` : '/'} className="feed-item">
                      <span className={`score-dot ${a.passed ? 'pass' : 'fail'}`}>{a.percent}%</span>
                      <span className="feed-text">
                        <strong>{a.candidateName}</strong>
                        <span className="muted">{a.testTitle}</span>
                      </span>
                      <span className="feed-time muted">{timeAgo(a.submittedAt)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}

function Metric({ value, label }) {
  return (
    <div className="metric">
      <strong>{value}</strong>
      <span>{label}</span>
    </div>
  );
}

export function StatusPill({ status }) {
  return <span className={`pill pill-${status}`}>{status === 'published' ? 'Live' : 'Draft'}</span>;
}

function EmptyState() {
  return (
    <section className="panel empty">
      <h2>Create your first test from Claude</h2>
      <p className="muted">It takes about a minute. You stay in control: nothing reaches candidates until you publish.</p>
      <ol className="steps">
        <li>
          <strong>Connect Claude once</strong>
          <span>Copy your connector link and add it in Claude.</span>
        </li>
        <li>
          <strong>Ask for a test</strong>
          <span>Describe the role, topics, time limit and pass mark.</span>
        </li>
        <li>
          <strong>Review and publish</strong>
          <span>Fix anything in the editor, then share one link with candidates.</span>
        </li>
      </ol>
      <div className="empty-actions">
        <Link className="btn btn-primary" to="/connect">Connect Claude</Link>
        <CopyButton value={SAMPLE_REQUEST} label="Copy an example request" copiedLabel="Request copied" />
      </div>
    </section>
  );
}
