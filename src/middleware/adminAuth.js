const crypto = require('crypto');
const env = require('../config/env');

const cookieName = 'custardpay_admin_session';
const sessionTtl = 8 * 60 * 60 * 1000;
const sessions = new Map();
const failedLogins = new Map();

function getSessionId(req) {
  const cookie = String(req.headers.cookie || '').split(';').map((part) => part.trim())
    .find((part) => part.startsWith(`${cookieName}=`));
  return cookie ? cookie.slice(cookieName.length + 1) : '';
}

function hasAdminSession(req) {
  const expiresAt = sessions.get(getSessionId(req));
  if (!expiresAt) return false;
  if (expiresAt <= Date.now()) {
    sessions.delete(getSessionId(req));
    return false;
  }
  return true;
}

function requireAdmin(req, res, next) {
  if (hasAdminSession(req) || (env.adminKey && req.headers['x-admin-key'] === env.adminKey)) return next();
  return res.status(401).json({ error: 'Admin authentication required.' });
}

function setSessionCookie(res, sessionId, maxAgeSeconds) {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  res.setHeader('Set-Cookie', [
    `${cookieName}=${sessionId}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${maxAgeSeconds}${secure}`,
  ]);
}

function safeEqual(left, right) {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

module.exports = {
  requireAdmin,
  hasAdminSession,
  sessions,
  failedLogins,
  sessionTtl,
  setSessionCookie,
  safeEqual,
  getSessionId,
};
