import { useEffect, useState } from 'react';
import { api } from '../api.js';
import CopyButton from '../components/CopyButton.jsx';

const EXAMPLES = [
  {
    title: 'Create a test',
    text:
      'Create a 10-question screening test in SkillCheck for a Junior Accountant. ' +
      'Cover bank reconciliation, journal entries and GST basics. 15 minutes, pass mark 70%.',
  },
  {
    title: 'Improve a test',
    text: 'In SkillCheck, make the hardest two questions of my Junior Accountant test worth 3 points each.',
  },
  {
    title: 'Pick who to interview',
    text: 'Who scored best on my Junior Accountant test in SkillCheck? Which three should I interview first, and why?',
  },
];

export default function Connect() {
  const [mcpUrl, setMcpUrl] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    api('/connection')
      .then((d) => setMcpUrl(d.mcpUrl))
      .catch((err) => setError(err.message));
  }, []);

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <h1>Connect Claude</h1>
          <p className="muted">
            Do this once. Claude then writes tests straight into this workspace, using your own Claude plan.
          </p>
        </div>
      </header>

      {error && <p className="alert alert-error">{error}</p>}

      <div className="connect-grid">
        <section className="panel">
          <ol className="setup">
            <li>
              <div>
                <h3>Copy your connector link</h3>
                <p className="muted">
                  The link is private to this workspace. Anyone who has it can create and read tests here, so
                  share it only with Claude.
                </p>
                <div className="key-box">
                  <span className="key-status">
                    <span className="dot-live" aria-hidden="true" /> Connector link ready
                  </span>
                  <CopyButton value={mcpUrl} label="Copy connector link" copiedLabel="Link copied" className="btn btn-primary" />
                </div>
              </div>
            </li>
            <li>
              <div>
                <h3>Add it in Claude</h3>
                <p className="muted">
                  In Claude, open <b>Settings</b>, then <b>Connectors</b>, and choose <b>Add custom connector</b>.
                  Name it <b>SkillCheck</b>, paste the link and select <b>Add</b>. No sign-in is needed.
                </p>
              </div>
            </li>
            <li>
              <div>
                <h3>Turn it on in a chat and ask</h3>
                <p className="muted">
                  Start a new chat, switch on SkillCheck from the tools menu below the message box, and send a
                  request. Your test appears on the Tests page within a few seconds.
                </p>
              </div>
            </li>
          </ol>
        </section>

        <aside className="panel">
          <div className="panel-head">
            <h2>Things to ask Claude</h2>
          </div>
          <ul className="examples">
            {EXAMPLES.map((ex) => (
              <li key={ex.title}>
                <strong>{ex.title}</strong>
                <p>{ex.text}</p>
                <CopyButton value={ex.text} label="Copy" copiedLabel="Copied" className="btn btn-small" />
              </li>
            ))}
          </ul>
        </aside>
      </div>
    </div>
  );
}
