import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, LETTERS } from '../api.js';
import CopyButton from '../components/CopyButton.jsx';
import { StatusPill } from './Dashboard.jsx';

// Only these fields are sent back to the server when saving
function toPayload(test) {
  return {
    title: test.title,
    role: test.role,
    description: test.description,
    durationMinutes: test.durationMinutes,
    passPercent: test.passPercent,
    questions: test.questions.map(({ _id, text, options, correctIndex, points }) => ({
      _id, text, options, correctIndex, points,
    })),
  };
}

let tempId = 0; // React needs a stable key for questions that aren't saved yet

export default function EditTest() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [test, setTest] = useState(null);
  const [savedJson, setSavedJson] = useState(''); // last saved version, to spot unsaved changes
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  function loadInto(data) {
    setTest(data);
    setSavedJson(JSON.stringify(toPayload(data)));
  }

  useEffect(() => {
    api(`/tests/${id}`).then(loadInto).catch((err) => setError(err.message));
  }, [id]);

  if (error && !test) return <p className="alert alert-error">{error}</p>;
  if (!test) return <p className="muted">Loading test…</p>;

  const dirty = JSON.stringify(toPayload(test)) !== savedJson;
  const published = test.status === 'published';
  const totalPoints = test.questions.reduce((sum, q) => sum + (Number(q.points) || 0), 0);

  // ---------- editing helpers (always copy, never change state in place) ----------
  const setField = (field, value) => setTest({ ...test, [field]: value });

  const setQuestion = (qi, changes) =>
    setTest({
      ...test,
      questions: test.questions.map((q, i) => (i === qi ? { ...q, ...changes } : q)),
    });

  const setOption = (qi, oi, value) =>
    setQuestion(qi, { options: test.questions[qi].options.map((o, i) => (i === oi ? value : o)) });

  const addOption = (qi) => setQuestion(qi, { options: [...test.questions[qi].options, ''] });

  const removeOption = (qi, oi) => {
    const q = test.questions[qi];
    // Keep the correct answer pointing at the same option after removal
    let correctIndex = q.correctIndex;
    if (oi === correctIndex) correctIndex = 0;
    else if (oi < correctIndex) correctIndex -= 1;
    setQuestion(qi, { options: q.options.filter((_, i) => i !== oi), correctIndex });
  };

  const addQuestion = () =>
    setField('questions', [
      ...test.questions,
      { key: `new-${tempId++}`, text: '', options: ['', ''], correctIndex: 0, points: 1 },
    ]);

  const removeQuestion = (qi) => setField('questions', test.questions.filter((_, i) => i !== qi));

  const moveQuestion = (qi, step) => {
    const target = qi + step;
    if (target < 0 || target >= test.questions.length) return;
    const list = [...test.questions];
    [list[qi], list[target]] = [list[target], list[qi]];
    setField('questions', list);
  };

  // ---------- server actions ----------
  async function save(extra = {}, message = 'Changes saved') {
    setBusy(true);
    setError('');
    try {
      const updated = await api(`/tests/${id}`, { method: 'PUT', body: { ...toPayload(test), ...extra } });
      loadInto(updated);
      setNotice(message);
      setTimeout(() => setNotice(''), 2200);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!window.confirm('Delete this test and all candidate results? This cannot be undone.')) return;
    await api(`/tests/${id}`, { method: 'DELETE' });
    navigate('/');
  }

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <Link to="/" className="back-link">Back to tests</Link>
          <h1>{test.title || 'Untitled test'}</h1>
          <div className="header-meta">
            <StatusPill status={test.status} />
            <span className="muted">{test.questions.length} questions, {totalPoints} points</span>
            {dirty && <span className="unsaved">Unsaved changes</span>}
          </div>
        </div>
        <Link className="btn" to={`/tests/${id}/results`}>View results</Link>
      </header>

      {error && <p className="alert alert-error">{error}</p>}
      {notice && <p className="alert alert-ok" role="status">✓ {notice}</p>}

      <div className="editor">
        <div className="editor-main">
          {test.questions.map((q, qi) => (
            <section className="panel question-card" key={q._id || q.key}>
              <div className="question-top">
                <span className="q-number">Q{qi + 1}</span>
                <label className="points-field">
                  Points
                  <input type="number" min={1} max={10} value={q.points}
                    onChange={(e) => setQuestion(qi, { points: Number(e.target.value) })} />
                </label>
                <div className="question-tools">
                  <button className="icon-btn" onClick={() => moveQuestion(qi, -1)} disabled={qi === 0} aria-label="Move question up">↑</button>
                  <button className="icon-btn" onClick={() => moveQuestion(qi, 1)} disabled={qi === test.questions.length - 1} aria-label="Move question down">↓</button>
                  <button className="icon-btn danger" onClick={() => removeQuestion(qi)} disabled={test.questions.length === 1} aria-label="Delete question">✕</button>
                </div>
              </div>

              <textarea className="question-text" rows={2} value={q.text} placeholder="Write the question"
                onChange={(e) => setQuestion(qi, { text: e.target.value })} />

              <p className="hint">Tap a letter to mark the correct answer.</p>
              <div className="option-list">
                {q.options.map((option, oi) => (
                  <div className={`option-row ${q.correctIndex === oi ? 'is-correct' : ''}`} key={oi}>
                    <button type="button"
                      className={`bubble bubble-btn ${q.correctIndex === oi ? 'bubble-marked' : ''}`}
                      onClick={() => setQuestion(qi, { correctIndex: oi })}
                      aria-label={`Mark option ${LETTERS[oi]} as correct`}
                      aria-pressed={q.correctIndex === oi}>
                      {LETTERS[oi]}
                    </button>
                    <input value={option} placeholder={`Option ${LETTERS[oi]}`}
                      onChange={(e) => setOption(qi, oi, e.target.value)} />
                    <button className="icon-btn" onClick={() => removeOption(qi, oi)} disabled={q.options.length <= 2}
                      aria-label={`Remove option ${LETTERS[oi]}`}>✕</button>
                  </div>
                ))}
              </div>
              {q.options.length < 6 && (
                <button className="link-btn" onClick={() => addOption(qi)}>Add option</button>
              )}
            </section>
          ))}

          <button className="add-question" onClick={addQuestion}>Add a question</button>
        </div>

        <aside className="editor-side">
          <section className="panel side-card">
            <h2>Publishing</h2>
            <p className="muted small">
              {published
                ? 'Candidates can open this test now. Unpublish to stop new attempts.'
                : 'Only you can see this draft. Publish it to get a link for candidates.'}
            </p>
            <div className="side-actions">
              {published ? (
                <>
                  <button className="btn btn-primary btn-block" onClick={() => save()} disabled={busy || !dirty}>Save changes</button>
                  <CopyButton value={test.shareUrl} label="Copy candidate link" copiedLabel="Link copied" className="btn btn-block" />
                  <a className="btn btn-block" href={`/t/${test.shareId}`} target="_blank" rel="noreferrer">Preview as candidate</a>
                  <button className="btn btn-ghost btn-block" onClick={() => save({ status: 'draft' }, 'Unpublished')} disabled={busy}>Unpublish</button>
                </>
              ) : (
                <>
                  <button className="btn btn-primary btn-block" onClick={() => save({ status: 'published' }, 'Published')} disabled={busy}>Publish</button>
                  <button className="btn btn-block" onClick={() => save()} disabled={busy || !dirty}>Save draft</button>
                </>
              )}
            </div>
          </section>

          <section className="panel side-card">
            <h2>Settings</h2>
            <label>
              Title
              <input value={test.title} onChange={(e) => setField('title', e.target.value)} />
            </label>
            <label>
              Role
              <input value={test.role} onChange={(e) => setField('role', e.target.value)} />
            </label>
            <label>
              Intro for candidates
              <textarea rows={3} value={test.description} onChange={(e) => setField('description', e.target.value)} />
            </label>
            <div className="field-pair">
              <label>
                Minutes
                <input type="number" min={1} max={180} value={test.durationMinutes}
                  onChange={(e) => setField('durationMinutes', Number(e.target.value))} />
              </label>
              <label>
                Pass mark %
                <input type="number" min={0} max={100} value={test.passPercent}
                  onChange={(e) => setField('passPercent', Number(e.target.value))} />
              </label>
            </div>
            <button className="link-btn danger" onClick={remove}>Delete this test</button>
          </section>
        </aside>
      </div>
    </div>
  );
}
