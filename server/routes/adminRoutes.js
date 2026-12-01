const express = require('express');
const {
  getPlatformOverview,
  getAllUsers,
  updateUserStatus,
  getAllSalons,
  updateSalonApproval,
  onboardSalonWithOwner,
  deleteSalonByAdmin,
  getAllSalonsDetailed,
  getCompletedServicesAudit
} = require('../controllers/adminController');
const { protect, restrictTo } = require('../middleware/authMiddleware');

const router = express.Router();

// Restrict all routes in this router strictly to the Platform Administrator
router.use(protect, restrictTo('admin'));

// Platform Overview
router.get('/overview', getPlatformOverview);

// User Management
router.get('/users', getAllUsers);
router.patch('/users/:id/status', updateUserStatus);

// Salon Oversight, Onboarding & Removal (Admin Only)
router.get('/salons', getAllSalons);
router.get('/salons/detailed', getAllSalonsDetailed);
router.post('/salons/onboard', onboardSalonWithOwner);
router.patch('/salons/:id/approval', updateSalonApproval);
router.delete('/salons/:id', deleteSalonByAdmin);

// Platform-Wide Services Audit (Which salon completed which services & customer details)
router.get('/services-audit', getCompletedServicesAudit);

module.exports = router;
