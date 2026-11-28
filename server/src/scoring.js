// Extra seconds allowed past the time limit before an attempt is flagged,
// to cover slow networks and the time taken to click Submit.
const GRACE_SECONDS = 30;

/**
 * Grades one candidate's answers against a test. No AI: just comparisons.
 *
 * @param {object} test        Test document (questions with correctIndex and points)
 * @param {Array}  rawAnswers  What the browser sent: answers[i] = chosen option index
 * @param {Date}   startedAt   When the candidate started (verified by the server)
 * @param {Date}   now         Submission time (passed in so it can be tested)
 */
export function scoreAttempt(test, rawAnswers, startedAt, now = new Date()) {
  // 1. Clean the answers. Anything that isn't a valid option index becomes null (skipped).
  //    This stops a tampered request from sending answers like 99 or "abc".
  const answers = test.questions.map((question, i) => {
    const answer = Array.isArray(rawAnswers) ? rawAnswers[i] : undefined;
    const isValid =
      Number.isInteger(answer) && answer >= 0 && answer < question.options.length;
    return isValid ? answer : null;
  });

  // 2. Add up points for correct answers
  let score = 0;
  let totalPoints = 0;
  test.questions.forEach((question, i) => {
    totalPoints += question.points;
    if (answers[i] === question.correctIndex) {
      score += question.points;
    }
  });

  // 3. Percentage and pass/fail
  const percent = totalPoints > 0 ? Math.round((score / totalPoints) * 100) : 0;
  const passed = percent >= test.passPercent;

  // 4. Timing, measured on the server, so the browser countdown can't be cheated
  const timeTakenSeconds = Math.max(
    0,
    Math.round((now.getTime() - new Date(startedAt).getTime()) / 1000)
  );
  const overTime = timeTakenSeconds > test.durationMinutes * 60 + GRACE_SECONDS;

  return { answers, score, totalPoints, percent, passed, timeTakenSeconds, overTime };
}