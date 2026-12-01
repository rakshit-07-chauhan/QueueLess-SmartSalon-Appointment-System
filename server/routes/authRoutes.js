const express = require('express');
const {
  registerCustomer,
  registerShopkeeper,
  login,
  logout,
  getMe,
  seedInitialAdmin
} = require('../controllers/authController');
const { protect, restrictTo } = require('../middleware/authMiddleware');

const router = express.Router();

// Public Authentication Endpoints
router.post('/register/customer', registerCustomer);
router.post('/register/shopkeeper', registerShopkeeper);
router.post('/login', login);
router.post('/logout', logout);
router.post('/seed-admin', seedInitialAdmin);

// Protected Identity Endpoint
router.get('/me', protect, getMe);

// Protected Role-Verification Test Endpoints
router.get('/test/protected', protect, (req, res) => {
  res.status(200).json({
    success: true,
    message: `Access granted to authenticated user: ${req.user.name} (${req.user.role})`,
    user: req.user
  });
});

router.get('/test/customer-only', protect, restrictTo('customer'), (req, res) => {
  res.status(200).json({
    success: true,
    message: `Access granted: Customer ${req.user.name}`
  });
});

router.get('/test/shopkeeper-only', protect, restrictTo('shopkeeper', 'admin'), (req, res) => {
  res.status(200).json({
    success: true,
    message: `Access granted: Shopkeeper ${req.user.name}`
  });
});

router.get('/test/staff-only', protect, restrictTo('staff', 'shopkeeper', 'admin'), (req, res) => {
  res.status(200).json({
    success: true,
    message: `Access granted: Staff / Operator ${req.user.name}`
  });
});

router.get('/test/admin-only', protect, restrictTo('admin'), (req, res) => {
  res.status(200).json({
    success: true,
    message: `Access granted: Platform Administrator ${req.user.name}`
  });
});

module.exports = router;
