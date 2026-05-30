const express = require('express');
const router = express.Router();
const TenantController = require('../controllers/TenantController');
const { adminAuth } = require('../middleware/auth');

router.use(adminAuth);

router.get('/', TenantController.getAllTenants);
router.get('/:id', TenantController.getTenant);
router.post('/', TenantController.createTenant);

router.post('/migrate', TenantController.startMigration);
router.get('/migrate/precheck', TenantController.precheckMigration);
router.get('/migrate/status', TenantController.getMigrationStatus);
router.get('/migrate/job/:job_id', TenantController.getJobStatus);

module.exports = router;
