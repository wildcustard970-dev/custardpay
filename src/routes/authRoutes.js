const express = require('express');
const requireAuth = require('../middleware/auth');
const validate = require('../middleware/validate');
const { authLimiter, registerLimiter } = require('../middleware/rateLimits');
const schemas = require('../validation/schemas');
const auth = require('../controllers/authController');

const router = express.Router();
router.post('/api/auth/register', registerLimiter, validate(schemas.register), auth.register);
router.post('/api/auth/login', authLimiter, validate(schemas.login), auth.login);
router.post('/api/auth/change-password', authLimiter, requireAuth, validate(schemas.changePassword), auth.changePassword);
router.get('/api/me', requireAuth, auth.me);
router.get('/api/profile', requireAuth, auth.getProfile);
router.put('/api/profile', requireAuth, validate(schemas.profile), auth.updateProfile);
module.exports = router;
