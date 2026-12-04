const jwt = require('jsonwebtoken');
const { jwtSecret } = require('../config/env');
const prisma = require('../config/prisma');

async function requireAuth(req, res, next) {
  const authorization = req.headers.authorization || '';
  const token = authorization.startsWith('Bearer ') ? authorization.slice(7) : '';
  let userId;
  try {
    const payload = jwt.verify(token, jwtSecret);
    userId = Number(payload.sub);
    if (!Number.isSafeInteger(userId) || userId < 1) throw new Error('Invalid subject');
  } catch {
    return res.status(401).json({ error: 'Authentication required.' });
  }

  const user = await prisma.user.findUnique({ where: { id: userId }, select: { status: true } });
  if (!user) return res.status(401).json({ error: 'Authentication required.' });
  if (user.status !== 'active') {
    return res.status(403).json({ error: 'This account is suspended. Contact support for assistance.' });
  }
  req.userId = userId;
  return next();
}

module.exports = requireAuth;
