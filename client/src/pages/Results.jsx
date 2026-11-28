import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, formatDuration } from '../api.js';

export default function Results() {
  const { id } = useParams();
  const [data, setData] = useState(null);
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
      setData({
        ...data,
        attempts: data.attempts.map((a) => (a.id === attemptId ? updated : a)),
      });
    } catch (err) {
      setError(err.message);
    }
  }

  if (error && !data) return <p className="error">{error}</p>;
  if (!data) return <p className="muted">Loading…</p>;

  const { test, attempts } = data;
  const passedCount = attempts.filter((a) => a.passed).length;
  const average = attempts.length
    ? Math.round(attempts.reduce((sum, a) => sum + a.percent, 0) / attempts.length)
    : 0;

  return (
    <>
      <div className="page-head">
        <div>
          <Link to="/" className="muted small">← All tests</Link>
          <h1>{test.title}</h1>
          <p className="muted">Ranked by score, then by time taken</p>
        </div>
        <div className="head-actions">
          <Link className="btn" to={`/tests/${id}/edit`}>Edit test</Link>
        </div>
      </div>

      {error && <p className="error">{error}</p>}

      <div className="stats">
        <div className="card stat"><div className="stat-num">{attempts.length}</div><div className="muted">Candidates</div></div>
        <div className="card stat"><div className="stat-num">{passedCount}</div><div className="muted">Passed ({test.passPercent}%+)</div></div>
        <div className="card stat"><div className="stat-num">{average}%</div><div className="muted">Average score</div></div>
      </div>

      {attempts.length === 0 ? (
        <div className="card empty">
          <h2>No candidates yet</h2>
          <p className="muted">
            {test.status === 'published'
              ? <>Share this link with candidates: <code>{test.shareUrl}</code></>
              : 'Publish the test from the edit page to get a link for candidates.'}
          </p>
        </div>
      ) : (
        <div className="card table-card">
          <table>
            <thead>
              <tr>
                <th className="num">#</th>
                <th>Candidate</th>
                <th className="num">Score</th>
                <th>Result</th>
                <th className="num">Time</th>
                <th>Decision</th>
              </tr>
            </thead>
            <tbody>
              {attempts.map((a, i) => (
                <tr key={a.id}>
                  <td className="num">{i + 1}</td>
                  <td>
                    <div className="strong">{a.candidateName}</div>
                    <div className="muted small">{a.candidateEmail}</div>
                  </td>
                  <td className="num">
                    <div className="strong">{a.percent}%</div>
                    <div className="muted small">{a.score}/{a.totalPoints} pts</div>
                  </td>
                  <td>
                    <span className={`badge ${a.passed ? 'pass' : 'fail'}`}>{a.passed ? 'Pass' : 'Fail'}</span>
                  </td>
                  <td className="num">
                    {formatDuration(a.timeTakenSeconds)}
                    {a.overTime && <div className="badge warn">Over time</div>}
                  </td>
                  <td>
                    <select value={a.decision} onChange={(e) => setDecision(a.id, e.target.value)}
                      className={`decision ${a.decision}`}>
                      <option value="pending">Pending</option>
                      <option value="shortlisted">Shortlisted</option>
                      <option value="rejected">Rejected</option>
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
