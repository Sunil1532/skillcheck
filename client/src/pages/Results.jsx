import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, formatDuration } from '../api.js';
import CopyButton from '../components/CopyButton.jsx';
import { StatusPill } from './Dashboard.jsx';

const FILTERS = [
  { value: 'all', label: 'All' },
  { value: 'pending', label: 'To review' },
  { value: 'shortlisted', label: 'Shortlisted' },
  { value: 'rejected', label: 'Rejected' },
];

export default function Results() {
  const { id } = useParams();
  const [data, setData] = useState(null);
  const [filter, setFilter] = useState('all');
  const [error, setError] = useState('');

  // Refresh every 5 seconds so new submissions appear on their own
  useEffect(() => {
    let active = true;
    const load = () =>
      api(`/tests/${id}/results`)
        .then((d) => {
          if (!active) return;
          setData(d);
          setError(''); // clear a temporary error once the server answers again
        })
        .catch((err) => active && setError(err.message));
    load();
    const timer = setInterval(load, 5000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [id]);

  async function setDecision(attemptId, decision) {
    try {
      const updated = await api(`/attempts/${attemptId}`, { method: 'PATCH', body: { decision } });
      setData((current) => ({
        ...current,
        attempts: current.attempts.map((a) => (a.id === attemptId ? updated : a)),
      }));
    } catch (err) {
      setError(err.message);
    }
  }

  if (error && !data) return <p className="alert alert-error">{error}</p>;
  if (!data) return <p className="muted">Loading results…</p>;

  const { test, attempts } = data;
  const passedCount = attempts.filter((a) => a.passed).length;
  const average = attempts.length
    ? Math.round(attempts.reduce((sum, a) => sum + a.percent, 0) / attempts.length)
    : null;
  const shortlisted = attempts.filter((a) => a.decision === 'shortlisted').length;
  const visible = filter === 'all' ? attempts : attempts.filter((a) => a.decision === filter);

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <Link to="/" className="back-link">Back to tests</Link>
          <h1>{test.title}</h1>
          <div className="header-meta">
            <StatusPill status={test.status} />
            <span className="muted">Ranked by score, then by speed</span>
          </div>
        </div>
        <div className="header-actions">
          {test.status === 'published' && (
            <CopyButton value={test.shareUrl} label="Copy candidate link" copiedLabel="Link copied" />
          )}
          <Link className="btn" to={`/tests/${id}/edit`}>Edit test</Link>
        </div>
      </header>

      {error && <p className="alert alert-error">{error}</p>}

      <section className="metrics" aria-label="Summary">
        <div className="metric"><strong>{attempts.length}</strong><span>Candidates</span></div>
        <div className="metric"><strong>{passedCount}</strong><span>Passed the {test.passPercent}% mark</span></div>
        <div className="metric"><strong>{average === null ? '–' : `${average}%`}</strong><span>Average score</span></div>
        <div className="metric"><strong>{shortlisted}</strong><span>Shortlisted</span></div>
      </section>

      {attempts.length === 0 ? (
        <section className="panel empty">
          <h2>No candidates yet</h2>
          <p className="muted">
            {test.status === 'published'
              ? 'Share the candidate link. Scores appear here the moment someone submits.'
              : 'This test is still a draft. Publish it from the editor to get a candidate link.'}
          </p>
          <div className="empty-actions">
            {test.status === 'published' ? (
              <CopyButton value={test.shareUrl} label="Copy candidate link" copiedLabel="Link copied" className="btn btn-primary" />
            ) : (
              <Link className="btn btn-primary" to={`/tests/${id}/edit`}>Review and publish</Link>
            )}
          </div>
        </section>
      ) : (
        <section className="panel">
          <div className="tabs" role="tablist" aria-label="Filter candidates">
            {FILTERS.map((f) => (
              <button key={f.value} role="tab" aria-selected={filter === f.value}
                className={`tab ${filter === f.value ? 'tab-active' : ''}`} onClick={() => setFilter(f.value)}>
                {f.label}
              </button>
            ))}
          </div>

          {visible.length === 0 ? (
            <p className="muted panel-pad">No candidates in this list.</p>
          ) : (
            <table className="results-table">
              <thead>
                <tr>
                  <th className="col-rank">Rank</th>
                  <th>Candidate</th>
                  <th>Score</th>
                  <th>Time</th>
                  <th>Decision</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((a) => (
                  <tr key={a.id}>
                    <td className="col-rank" data-label="Rank">{attempts.indexOf(a) + 1}</td>
                    <td data-label="Candidate">
                      <div>
                        <div className="strong">{a.candidateName}</div>
                        <div className="muted small">{a.candidateEmail}</div>
                      </div>
                    </td>
                    <td data-label="Score">
                      <div>
                      <div className="score-cell">
                        <div className="score-bar" aria-hidden="true">
                          <span className={a.passed ? 'pass' : 'fail'} style={{ width: `${a.percent}%` }} />
                          <i style={{ left: `${test.passPercent}%` }} />
                        </div>
                        <span className="strong">{a.percent}%</span>
                        <span className={`pill ${a.passed ? 'pill-pass' : 'pill-fail'}`}>{a.passed ? 'Pass' : 'Fail'}</span>
                      </div>
                      <div className="muted small">{a.score} of {a.totalPoints} points</div>
                      </div>
                    </td>
                    <td data-label="Time">
                      <div>
                        {formatDuration(a.timeTakenSeconds)}
                        {a.overTime && <div className="pill pill-warn">Over time</div>}
                      </div>
                    </td>
                    <td data-label="Decision">
                      <select value={a.decision} onChange={(e) => setDecision(a.id, e.target.value)}
                        className={`decision decision-${a.decision}`} aria-label={`Decision for ${a.candidateName}`}>
                        <option value="pending">To review</option>
                        <option value="shortlisted">Shortlisted</option>
                        <option value="rejected">Rejected</option>
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      )}
    </div>
  );
}
