import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, copyText } from '../api.js';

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

  if (error && !test) return <p className="error">{error}</p>;
  if (!test) return <p className="muted">Loading…</p>;

  const dirty = JSON.stringify(toPayload(test)) !== savedJson;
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
  async function save(extra = {}, message = 'Saved') {
    setBusy(true);
    setError('');
    try {
      const updated = await api(`/tests/${id}`, { method: 'PUT', body: { ...toPayload(test), ...extra } });
      loadInto(updated);
      setNotice(message);
      setTimeout(() => setNotice(''), 2000);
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

  const published = test.status === 'published';

  return (
    <>
      <div className="page-head">
        <div>
          <Link to="/" className="muted small">← All tests</Link>
          <h1>{test.title || 'Untitled test'}</h1>
          <p className="muted">
            <span className={`badge ${test.status}`}>{published ? 'Live' : 'Draft'}</span>{' '}
            {test.questions.length} questions · {totalPoints} points
            {dirty && <span className="unsaved"> · Unsaved changes</span>}
          </p>
        </div>
        <div className="head-actions">
          <Link className="btn" to={`/tests/${id}/results`}>Results</Link>
          <button className="btn" onClick={() => save()} disabled={busy || !dirty}>Save</button>
          {published ? (
            <button className="btn" onClick={() => save({ status: 'draft' }, 'Unpublished')} disabled={busy}>
              Unpublish
            </button>
          ) : (
            <button className="btn btn-primary" onClick={() => save({ status: 'published' }, 'Published')} disabled={busy}>
              Save & publish
            </button>
          )}
        </div>
      </div>

      {error && <p className="error">{error}</p>}
      {notice && <p className="notice">{notice} ✓</p>}

      {published && (
        <div className="card share">
          <span>Candidate link:</span>
          <code>{test.shareUrl}</code>
          <button className="btn" onClick={() => copyText(test.shareUrl)}>Copy</button>
          <a className="btn" href={test.shareUrl} target="_blank" rel="noreferrer">Open</a>
        </div>
      )}

      <section className="card">
        <h2>Test details</h2>
        <div className="grid-2">
          <label>
            Title
            <input value={test.title} onChange={(e) => setField('title', e.target.value)} />
          </label>
          <label>
            Role
            <input value={test.role} onChange={(e) => setField('role', e.target.value)} />
          </label>
        </div>
        <label>
          Intro for candidates
          <textarea rows={2} value={test.description} onChange={(e) => setField('description', e.target.value)} />
        </label>
        <div className="grid-2">
          <label>
            Time limit (minutes)
            <input type="number" min={1} max={180} value={test.durationMinutes}
              onChange={(e) => setField('durationMinutes', Number(e.target.value))} />
          </label>
          <label>
            Pass mark (%)
            <input type="number" min={0} max={100} value={test.passPercent}
              onChange={(e) => setField('passPercent', Number(e.target.value))} />
          </label>
        </div>
      </section>

      {test.questions.map((q, qi) => (
        <section className="card question" key={q._id || q.key}>
          <div className="question-head">
            <h3>Question {qi + 1}</h3>
            <div className="row-actions">
              <label className="inline">
                Points
                <input type="number" min={1} max={10} value={q.points}
                  onChange={(e) => setQuestion(qi, { points: Number(e.target.value) })} />
              </label>
              <button className="btn btn-ghost" onClick={() => moveQuestion(qi, -1)} disabled={qi === 0} title="Move up">↑</button>
              <button className="btn btn-ghost" onClick={() => moveQuestion(qi, 1)} disabled={qi === test.questions.length - 1} title="Move down">↓</button>
              <button className="btn btn-ghost danger" onClick={() => removeQuestion(qi)} disabled={test.questions.length === 1}>Remove</button>
            </div>
          </div>

          <textarea rows={2} value={q.text} placeholder="Question text"
            onChange={(e) => setQuestion(qi, { text: e.target.value })} />

          <p className="muted small">Select the correct answer:</p>
          {q.options.map((option, oi) => (
            <div className={`option ${q.correctIndex === oi ? 'correct' : ''}`} key={oi}>
              <input type="radio" name={`correct-${qi}`} checked={q.correctIndex === oi}
                onChange={() => setQuestion(qi, { correctIndex: oi })} />
              <input value={option} placeholder={`Option ${oi + 1}`}
                onChange={(e) => setOption(qi, oi, e.target.value)} />
              <button className="btn btn-ghost" onClick={() => removeOption(qi, oi)} disabled={q.options.length <= 2} title="Remove option">✕</button>
            </div>
          ))}
          {q.options.length < 6 && (
            <button className="btn btn-ghost" onClick={() => addOption(qi)}>+ Add option</button>
          )}
        </section>
      ))}

      <div className="bottom-actions">
        <button className="btn" onClick={addQuestion}>+ Add question</button>
        <button className="btn btn-ghost danger" onClick={remove}>Delete test</button>
      </div>
    </>
  );
}
