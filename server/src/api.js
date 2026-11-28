import { Router } from 'express';
import crypto from 'node:crypto';
import { Test } from './models/Test.js';
import { Attempt } from './models/Attempt.js';
import { requireAuth } from './auth.js';
import { scoreAttempt } from './scoring.js';

export const apiRouter = Router();

// ------------------------------------------------------------------
// Helpers (also used by mcp.js, so Claude and the web app see the same data)
// ------------------------------------------------------------------

// Public link a candidate opens to take the test
// BASE_URL without any trailing slash, so links never contain "//"
export function baseUrl() {
  return String(process.env.BASE_URL || '').replace(/\/+$/, '');
}

export function shareUrl(test) {
  return `${baseUrl()}/t/${test.shareId}`;
}

// Short summary of a test, used in lists
export function testSummary(test, attemptCount = 0) {
  return {
    id: test._id.toString(),
    title: test.title,
    role: test.role,
    status: test.status,
    questionCount: test.questions.length,
    durationMinutes: test.durationMinutes,
    passPercent: test.passPercent,
    attemptCount,
    shareUrl: shareUrl(test),
    updatedAt: test.updatedAt,
  };
}

// One candidate's result row, used by the results page and by Claude
export function attemptSummary(a) {
  return {
    id: a._id.toString(),
    candidateName: a.candidateName,
    candidateEmail: a.candidateEmail,
    score: a.score,
    totalPoints: a.totalPoints,
    percent: a.percent,
    passed: a.passed,
    timeTakenSeconds: a.timeTakenSeconds,
    overTime: a.overTime,
    decision: a.decision,
    submittedAt: a.submittedAt,
  };
}

// Signed "start token": proves when the candidate started, can't be edited.
// Format: <base64 data>.<signature>
function signToken(payload) {
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto
    .createHmac('sha256', process.env.SESSION_SECRET)
    .update(body)
    .digest('base64url');
  return `${body}.${sig}`;
}

function verifyToken(token) {
  if (typeof token !== 'string' || !token.includes('.')) return null;
  const [body, sig] = token.split('.');
  const expected = crypto
    .createHmac('sha256', process.env.SESSION_SECRET)
    .update(body)
    .digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    return JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// ------------------------------------------------------------------
// Recruiter routes (login required)
// ------------------------------------------------------------------

// Per-test candidate stats: how many took it, how many passed, average score
async function statsByTest() {
  const rows = await Attempt.aggregate([
    {
      $group: {
        _id: '$test',
        count: { $sum: 1 },
        passed: { $sum: { $cond: ['$passed', 1, 0] } },
        avgPercent: { $avg: '$percent' },
      },
    },
  ]);
  return new Map(rows.map((r) => [r._id.toString(), r]));
}

// GET /api/tests — all tests, newest first, with candidate stats for each
apiRouter.get('/tests', requireAuth, async (req, res) => {
  const tests = await Test.find().sort({ updatedAt: -1 });
  const stats = await statsByTest();
  res.json(
    tests.map((t) => {
      const s = stats.get(t._id.toString());
      return {
        ...testSummary(t, s?.count || 0),
        passedCount: s?.passed || 0,
        avgPercent: s ? Math.round(s.avgPercent) : null,
      };
    })
  );
});

// GET /api/overview — totals for the dashboard + the latest candidates across all tests
apiRouter.get('/overview', requireAuth, async (req, res) => {
  const [testCount, liveCount, candidateCount, passedCount, recent] = await Promise.all([
    Test.countDocuments(),
    Test.countDocuments({ status: 'published' }),
    Attempt.countDocuments(),
    Attempt.countDocuments({ passed: true }),
    Attempt.find().sort({ submittedAt: -1 }).limit(8).populate('test', 'title'),
  ]);
  res.json({
    testCount,
    liveCount,
    candidateCount,
    passRate: candidateCount ? Math.round((passedCount / candidateCount) * 100) : null,
    recent: recent.map((a) => ({
      ...attemptSummary(a),
      testId: a.test?._id?.toString() || null,
      testTitle: a.test?.title || 'Deleted test',
    })),
  });
});

// GET /api/tests/:id — one full test, including correct answers (recruiter only)
apiRouter.get('/tests/:id', requireAuth, async (req, res) => {
  const test = await Test.findById(req.params.id);
  if (!test) return res.status(404).json({ error: 'Test not found' });
  res.json({
    ...test.toObject(),
    id: test._id.toString(),
    totalPoints: test.totalPoints,
    shareUrl: shareUrl(test),
  });
});

// PUT /api/tests/:id — save the recruiter's edits
const EDITABLE_FIELDS = [
  'title', 'role', 'description', 'durationMinutes', 'passPercent', 'status', 'questions',
];

apiRouter.put('/tests/:id', requireAuth, async (req, res) => {
  const test = await Test.findById(req.params.id);
  if (!test) return res.status(404).json({ error: 'Test not found' });

  for (const field of EDITABLE_FIELDS) {
    if (req.body[field] !== undefined) test[field] = req.body[field];
  }
  await test.save(); // runs the validators from Test.js
  res.json({ ...test.toObject(), id: test._id.toString(), shareUrl: shareUrl(test) });
});

// DELETE /api/tests/:id — remove a test and its attempts
apiRouter.delete('/tests/:id', requireAuth, async (req, res) => {
  const test = await Test.findById(req.params.id);
  if (!test) return res.status(404).json({ error: 'Test not found' });
  await Attempt.deleteMany({ test: test._id });
  await test.deleteOne();
  res.json({ ok: true });
});

// GET /api/tests/:id/results — candidates ranked: highest score first, then fastest
apiRouter.get('/tests/:id/results', requireAuth, async (req, res) => {
  const test = await Test.findById(req.params.id);
  if (!test) return res.status(404).json({ error: 'Test not found' });
  const attempts = await Attempt.find({ test: test._id }).sort({
    percent: -1,
    timeTakenSeconds: 1,
  });
  res.json({
    test: testSummary(test, attempts.length),
    attempts: attempts.map(attemptSummary),
  });
});

// PATCH /api/attempts/:id — recruiter marks a candidate shortlisted / rejected
apiRouter.patch('/attempts/:id', requireAuth, async (req, res) => {
  const attempt = await Attempt.findByIdAndUpdate(
    req.params.id,
    { decision: req.body.decision },
    { returnDocument: 'after', runValidators: true }
  );
  if (!attempt) return res.status(404).json({ error: 'Candidate not found' });
  res.json(attemptSummary(attempt));
});

// GET /api/connection — the MCP link shown on the dashboard for connecting Claude
apiRouter.get('/connection', requireAuth, (req, res) => {
  res.json({ mcpUrl: `${baseUrl()}/mcp?key=${process.env.MCP_KEY}` });
});

// ------------------------------------------------------------------
// Candidate routes (public, no login). Correct answers are NEVER sent.
// ------------------------------------------------------------------

async function findPublishedTest(shareId) {
  return Test.findOne({ shareId, status: 'published' });
}

// GET /api/public/tests/:shareId — intro screen: title and rules, no questions yet
apiRouter.get('/public/tests/:shareId', async (req, res) => {
  const test = await findPublishedTest(req.params.shareId);
  if (!test) return res.status(404).json({ error: 'This test is not available' });
  res.json({
    title: test.title,
    role: test.role,
    description: test.description,
    durationMinutes: test.durationMinutes,
    questionCount: test.questions.length,
  });
});

// POST /api/public/tests/:shareId/start  { name, email }
// Starts the clock and returns the questions WITHOUT the answers
apiRouter.post('/public/tests/:shareId/start', async (req, res) => {
  const test = await findPublishedTest(req.params.shareId);
  if (!test) return res.status(404).json({ error: 'This test is not available' });

  const name = String(req.body?.name || '').trim();
  const email = String(req.body?.email || '').trim().toLowerCase();
  if (!name) return res.status(400).json({ error: 'Please enter your name' });
  if (!EMAIL_PATTERN.test(email)) {
    return res.status(400).json({ error: 'Please enter a valid email' });
  }

  const alreadyTaken = await Attempt.exists({ test: test._id, candidateEmail: email });
  if (alreadyTaken) {
    return res.status(409).json({ error: 'You have already submitted this test' });
  }

  const startToken = signToken({ shareId: test.shareId, name, email, startedAt: Date.now() });
  res.json({
    startToken,
    durationMinutes: test.durationMinutes,
    questions: test.questions.map((q) => ({ text: q.text, options: q.options })),
  });
});

// POST /api/public/tests/:shareId/submit  { startToken, answers }
apiRouter.post('/public/tests/:shareId/submit', async (req, res) => {
  const payload = verifyToken(req.body?.startToken);
  if (!payload || payload.shareId !== req.params.shareId) {
    return res.status(400).json({ error: 'Invalid or expired session. Please start again.' });
  }

  const test = await findPublishedTest(req.params.shareId);
  if (!test) return res.status(404).json({ error: 'This test is not available' });

  const startedAt = new Date(payload.startedAt);
  const result = scoreAttempt(test, req.body.answers, startedAt);

  await Attempt.create({
    test: test._id,
    candidateName: payload.name,
    candidateEmail: payload.email,
    startedAt,
    ...result,
  });

  // The candidate is not shown their score, so answers can't be passed around
  res.json({ ok: true, message: 'Thank you! Your answers have been submitted.' });
});

// ------------------------------------------------------------------
// Error handler: turns database errors into clear messages for the UI
// ------------------------------------------------------------------
apiRouter.use((err, req, res, next) => {
  if (err.name === 'ValidationError') {
    const messages = Object.values(err.errors).map((e) => e.message);
    return res.status(400).json({ error: messages.join('; ') });
  }
  if (err.name === 'CastError') {
    return res.status(404).json({ error: 'Not found' });
  }
  if (err.code === 11000) {
    return res.status(409).json({ error: 'You have already submitted this test' });
  }
  console.error(err);
  res.status(500).json({ error: 'Something went wrong' });
});
