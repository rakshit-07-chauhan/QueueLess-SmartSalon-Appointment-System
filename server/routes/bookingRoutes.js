const express = require('express');
const {
  createAppointment,
  getMyAppointments,
  lookupAppointmentsByPhone,
  getAppointmentById,
  cancelAppointment,
  rescheduleAppointment,
  updateAppointmentStatus
} = require('../controllers/bookingController');
const { protect, optionalAuth } = require('../middleware/authMiddleware');

const router = express.Router();

// Public Customer Endpoints (Frictionless Booking - No Login Required!)
router.post('/', optionalAuth, createAppointment);
router.get('/lookup', lookupAppointmentsByPhone);
router.patch('/:id/cancel', optionalAuth, cancelAppointment);

// Authenticated Endpoints (Salon Managers, Staff, Authenticated Users)
router.get('/mine', protect, getMyAppointments);
router.get('/:id', optionalAuth, getAppointmentById);
router.patch('/:id/reschedule', optionalAuth, rescheduleAppointment);
router.patch('/:id/status', protect, updateAppointmentStatus);

module.exports = router;
