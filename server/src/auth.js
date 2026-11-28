import { Router } from 'express';
import crypto from 'node:crypto';

const COOKIE_NAME = 'sc_session';
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

// Compares two strings in constant time, so an attacker can't guess
// the password one character at a time by measuring response speed.
function safeEqual(a, b) {
  const bufA = Buffer.from(String(a));
  const bufB = Buffer.from(String(b));
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

// Guard for recruiter-only routes. Put it in front of any route that needs login.
export function requireAuth(req, res, next) {
  const email = req.signedCookies?.[COOKIE_NAME];
  if (!email) {
    return res.status(401).json({ error: 'Please log in' });
  }
  req.user = { email };
  next();
}

export const authRouter = Router();

// POST /api/auth/login  { email, password }
authRouter.post('/login', (req, res) => {
  const { email = '', password = '' } = req.body || {};

  const emailOk = safeEqual(email.trim().toLowerCase(), process.env.ADMIN_EMAIL.toLowerCase());
  const passwordOk = safeEqual(password, process.env.ADMIN_PASSWORD);

  if (!emailOk || !passwordOk) {
    // Same message for both cases, so we don't reveal which part was wrong
    return res.status(401).json({ error: 'Wrong email or password' });
  }

  res.cookie(COOKIE_NAME, process.env.ADMIN_EMAIL, {
    signed: true,                                   // tamper-proof (uses SESSION_SECRET)
    httpOnly: true,                                 // page scripts can't read it
    sameSite: 'lax',                                // not sent on cross-site form posts
    secure: process.env.NODE_ENV === 'production',  // HTTPS-only when live
    maxAge: SEVEN_DAYS_MS,
  });

  res.json({ email: process.env.ADMIN_EMAIL });
});

// POST /api/auth/logout
authRouter.post('/logout', (req, res) => {
  res.clearCookie(COOKIE_NAME);
  res.json({ ok: true });
});

// GET /api/auth/me — React calls this on load to check if the recruiter is logged in
authRouter.get('/me', requireAuth, (req, res) => {
  res.json({ email: req.user.email });
});
