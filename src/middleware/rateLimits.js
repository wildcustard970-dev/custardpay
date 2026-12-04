const rateLimit = require('express-rate-limit');

function createLimiter(windowMs, limit, error) {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error },
  });
}

module.exports = {
  authLimiter: createLimiter(15 * 60 * 1000, 30, 'Too many authentication attempts. Try again later.'),
  registerLimiter: createLimiter(60 * 60 * 1000, 10, 'Too many registration attempts. Try again later.'),
  chatLimiter: createLimiter(60 * 1000, 12, 'Too many assistant requests. Try again in a minute.'),
};
