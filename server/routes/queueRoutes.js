const express = require('express');
const {
  getLiveSalonQueue,
  createWalkIn,
  updateEntryStatus,
  checkIn,
  getCustomerQueueStatus,
  getMyActiveQueue
} = require('../controllers/queueController');
const { protect, restrictTo, verifySalonOwnership } = require('../middleware/authMiddleware');

const router = express.Router();

// Customer active queue check
router.get('/my-active', protect, getMyActiveQueue);

// Customer queue lookup by token
router.get('/status/:tokenNumber', getCustomerQueueStatus);

// Appointment check-in to enter queue
router.post('/check-in/:appointmentId', protect, checkIn);

// Live salon queue view
router.get('/:salonId/live', getLiveSalonQueue);

// Management: Add walk-in customer (supports both /:salonId/walk-in and /:salonId/walkin)
router.post('/:salonId/walk-in', protect, restrictTo('shopkeeper', 'staff', 'admin'), verifySalonOwnership, createWalkIn);
router.post('/:salonId/walkin', protect, restrictTo('shopkeeper', 'staff', 'admin'), verifySalonOwnership, createWalkIn);

// Management: Update queue status (waiting, called, in-progress, completed, cancelled, no-show)
router.patch('/entry/:id/status', protect, restrictTo('shopkeeper', 'staff', 'admin'), updateEntryStatus);

module.exports = router;
