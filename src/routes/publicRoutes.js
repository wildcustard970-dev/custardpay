const express = require('express');
const publicController = require('../controllers/publicController');

const router = express.Router();
router.get('/api/health', publicController.health);
router.get('/api/health/live', publicController.health);
router.get('/api/health/ready', publicController.readiness);
router.get('/api/announcements', publicController.announcements);
router.get('/admin', publicController.operatorPage);
router.get('/privacy', publicController.privacyPage);
router.get('/license', publicController.licensePage);
module.exports = router;
