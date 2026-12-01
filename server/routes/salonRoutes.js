const express = require('express');
const {
  getNearbySalons,
  getSalonById,
  getSalonWorkingHours,
  createSalon,
  getMySalons,
  updateSalon,
  deleteSalon
} = require('../controllers/salonController');
const {
  getSalonServices,
  createService
} = require('../controllers/serviceController');
const {
  getSalonStaff,
  getStaffForService,
  createStaff
} = require('../controllers/staffController');
const {
  getSlotAvailability,
  getSalonAppointments
} = require('../controllers/bookingController');
const { getSalonAnalytics } = require('../controllers/adminController');
const { protect, restrictTo, verifySalonOwnership } = require('../middleware/authMiddleware');

const router = express.Router();

// Geospatial Nearby Discovery (1-2 KM radius)
router.get('/nearby', getNearbySalons);

// Shopkeeper salon management
router.get('/mine', protect, restrictTo('shopkeeper', 'admin'), getMySalons);
router.post('/', protect, restrictTo('shopkeeper', 'admin'), createSalon);
// Public profile, availability, and working hours
router.get('/:id/hours', getSalonWorkingHours);
router.get('/:salonId/availability', getSlotAvailability);
router.get('/:salonId/appointments', protect, verifySalonOwnership, getSalonAppointments);
router.get('/:salonId/analytics', protect, getSalonAnalytics);

router.route('/:id')
  .get(getSalonById)
  .patch(protect, restrictTo('shopkeeper', 'admin'), verifySalonOwnership, updateSalon)
  .put(protect, restrictTo('shopkeeper', 'admin'), verifySalonOwnership, updateSalon)
  .delete(protect, deleteSalon);

// Nested Service routes for a specific salon
router.get('/:salonId/services', getSalonServices);
router.post('/:salonId/services', protect, restrictTo('shopkeeper', 'admin'), verifySalonOwnership, createService);

// Qualified staff for a specific service
router.get('/:salonId/services/:serviceId/staff', getStaffForService);

// Nested Staff routes for a specific salon
router.get('/:salonId/staff', getSalonStaff);
router.post('/:salonId/staff', protect, restrictTo('shopkeeper', 'admin'), verifySalonOwnership, createStaff);

module.exports = router;
