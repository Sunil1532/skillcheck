import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, copyText } from '../api.js';

const SAMPLE_PROMPT =
  'Create a 10-question screening test in SkillCheck for a Junior Accountant. ' +
  'Cover bank reconciliation, journal entries and GST basics. 15 minutes, pass mark 70%.';

export default function Dashboard() {
  const [tests, setTests] = useState(null);
  const [mcpUrl, setMcpUrl] = useState('');
  const [error, setError] = useState('');
  const [copied, setCopied] = useState('');

  // Load tests now, then every 5 seconds, so a test Claude just created
  // appears on its own without pressing refresh.
  useEffect(() => {
    let active = true;
    const load = () =>
      api('/tests')
                .then((data) => {
          if (!active) return;
          setTests(data);
          setError(''); // clear a temporary error once the server answers again
        })
        .catch((err) => active && setError(err.message));
    load();
    const timer = setInterval(load, 5000);
    api('/connection').then((d) => active && setMcpUrl(d.mcpUrl)).catch(() => {});
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  async function copy(label, text) {
    if (await copyText(text)) {
      setCopied(label);
      setTimeout(() => setCopied(''), 1500);
    }
  }

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Hiring tests</h1>
          <p className="muted">Ask Claude to create a test. It lands here as a draft for you to check and publish.</p>
        </div>
      </div>

      {error && <p className="error">{error}</p>}

      {tests === null ? (
        <p className="muted">Loading…</p>
      ) : tests.length === 0 ? (
        <div className="card empty">
          <h2>No tests yet</h2>
          <p>Connect Claude below, then try this request in Claude:</p>
          <blockquote>{SAMPLE_PROMPT}</blockquote>
          <button className="btn" onClick={() => copy('prompt', SAMPLE_PROMPT)}>
            {copied === 'prompt' ? 'Copied ✓' : 'Copy request'}
          </button>
        </div>
      ) : (
        <div className="card table-card">
          <table>
            <thead>
              <tr>
                <th>Test</th>
                <th>Status</th>
                <th className="num">Questions</th>
                <th className="num">Candidates</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {tests.map((t) => (
                <tr key={t.id}>
                  <td>
                    <div className="strong">{t.title}</div>
                    <div className="muted small">{t.role} · {t.durationMinutes} min · pass {t.passPercent}%</div>
                  </td>
                  <td>
                    <span className={`badge ${t.status}`}>{t.status === 'published' ? 'Live' : 'Draft'}</span>
                  </td>
                  <td className="num">{t.questionCount}</td>
                  <td className="num">{t.attemptCount}</td>
                  <td>
                    <div className="actions">
                    <Link className="btn" to={`/tests/${t.id}/edit`}>Edit</Link>
                    <Link className="btn" to={`/tests/${t.id}/results`}>Results</Link>
                    {t.status === 'published' && (
                      <button className="btn" onClick={() => copy(t.id, t.shareUrl)}>
                        {copied === t.id ? 'Copied ✓' : 'Copy link'}
                      </button>
                    )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <details className="card connect" open={tests !== null && tests.length === 0}>
        <summary>Connect your Claude</summary>
        <ol>
          <li>In Claude, open <b>Settings → Connectors</b> and choose <b>Add custom connector</b>.</li>
          <li>Name it <b>SkillCheck</b> and paste this URL:</li>
        </ol>
        <div className="copy-row">
          <code>{mcpUrl || 'Loading…'}</code>
          <button className="btn" onClick={() => copy('mcp', mcpUrl)} disabled={!mcpUrl}>
            {copied === 'mcp' ? 'Copied ✓' : 'Copy'}
          </button>
        </div>
        <p className="muted small">
          Keep this URL private: it contains your workspace key. In a chat, enable the SkillCheck connector and ask for a test.
        </p>
      </details>
    </>
  );
}
