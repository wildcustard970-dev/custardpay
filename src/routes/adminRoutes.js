const express = require('express');
const admin = require('../middleware/adminAuth');
const validate = require('../middleware/validate');
const schemas = require('../validation/schemas');
const controller = require('../controllers/adminController');
const publicController = require('../controllers/publicController');

const router = express.Router();
router.get('/admin/manage', (req, _res, next) => {
  req.hasAdminSession = admin.hasAdminSession(req);
  next();
}, publicController.publisherManagementPage);

router.post('/api/admin/session', validate(schemas.adminSession), controller.createSession);
router.get('/api/admin/session', controller.getSession);
router.delete('/api/admin/session', controller.deleteSession);

router.get('/api/admin/users', admin.requireAdmin, validate(schemas.userSearch, 'query'), controller.users);
router.get('/api/admin/users/:id', admin.requireAdmin, validate(schemas.userId, 'params'), controller.getUser);
router.post('/api/admin/users/:id/status', admin.requireAdmin, validate(schemas.userId, 'params'), validate(schemas.userStatus), controller.setUserStatus);
router.get('/api/admin/announcements', admin.requireAdmin, controller.announcements);
router.post('/api/admin/announcements', admin.requireAdmin, validate(schemas.announcement), controller.createAnnouncement);
router.put('/api/admin/announcements/:id', admin.requireAdmin, validate(schemas.entityId, 'params'), validate(schemas.announcement), controller.updateAnnouncement);
router.post('/api/admin/announcements/:id/status', admin.requireAdmin, validate(schemas.entityId, 'params'), validate(schemas.announcementStatus), controller.setAnnouncementStatus);
router.delete('/api/admin/announcements/:id', admin.requireAdmin, validate(schemas.entityId, 'params'), controller.deleteAnnouncement);
router.get('/api/admin/support', admin.requireAdmin, controller.support);
router.post('/api/admin/support/:id/review', admin.requireAdmin, validate(schemas.entityId, 'params'), validate(schemas.supportStatus), controller.reviewSupport);
router.get('/api/admin/payouts', admin.requireAdmin, controller.payouts);
router.get('/api/admin/placements', admin.requireAdmin, controller.placements);
router.post('/api/admin/placements/:id/review', admin.requireAdmin, validate(schemas.entityId, 'params'), validate(schemas.placementStatus), controller.reviewPlacement);
router.post('/api/admin/payouts/:id/review', admin.requireAdmin, validate(schemas.entityId, 'params'), validate(schemas.payoutStatus), controller.reviewPayout);

module.exports = router;
