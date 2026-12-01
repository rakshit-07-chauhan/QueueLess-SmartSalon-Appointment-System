const { Staff, Service, Salon } = require('../models');
const AppError = require('../utils/appError');
const asyncHandler = require('../utils/asyncHandler');

/**
 * @route   GET /api/salons/:salonId/staff
 * @desc    Get active staff list for a salon
 * @access  Public
 */
const getSalonStaff = asyncHandler(async (req, res, next) => {
  const { salonId } = req.params;
  const staff = await Staff.find({ salonId, isActive: true })
    .populate('assignedServices', 'serviceName price durationMinutes')
    .sort({ name: 1 });

  res.status(200).json({
    success: true,
    count: staff.length,
    staff
  });
});

/**
 * @route   POST /api/salons/:salonId/staff
 * @desc    Add a new staff member to a salon
 * @access  Protected (Shopkeeper / Admin)
 */
const createStaff = asyncHandler(async (req, res, next) => {
  const { salonId } = req.params;
  const { name, phone, roleTitle, assignedServices, workingSchedule, breaks, weeklyHolidays } = req.body;

  if (!name) {
    return next(new AppError('Staff member name is required.', 400));
  }

  const staff = await Staff.create({
    salonId,
    name: name.trim(),
    phone: phone ? phone.trim() : '',
    roleTitle: roleTitle ? roleTitle.trim() : 'Stylist',
    assignedServices: Array.isArray(assignedServices) ? assignedServices : [],
    workingSchedule: workingSchedule || { startTime: '09:00', endTime: '20:00' },
    breaks: Array.isArray(breaks) ? breaks : [],
    weeklyHolidays: Array.isArray(weeklyHolidays) ? weeklyHolidays : [],
    isActive: true
  });

  res.status(201).json({
    success: true,
    message: 'Staff member added successfully!',
    staff
  });
});

/**
 * @route   PATCH /api/staff/:id
 * @desc    Update staff profile, schedule, breaks, or assigned services
 * @access  Protected (Shopkeeper / Admin)
 */
const updateStaff = asyncHandler(async (req, res, next) => {
  const { id } = req.params;

  const existingStaff = await Staff.findById(id);
  if (!existingStaff) {
    return next(new AppError('Staff member not found with requested ID.', 404));
  }

  // Multi-tenant Ownership Verification: Shopkeeper must own the parent salon
  if (req.user.role !== 'admin') {
    const salon = await Salon.findById(existingStaff.salonId);
    const ownerId = salon?.ownerId?._id || salon?.ownerId;
    if (!salon || !ownerId || ownerId.toString() !== req.user._id.toString()) {
      return next(new AppError('Forbidden: You can only edit staff belonging to your own salon.', 403));
    }
  }

  const allowedFields = [
    'name',
    'phone',
    'roleTitle',
    'assignedServices',
    'workingSchedule',
    'breaks',
    'weeklyHolidays',
    'isActive'
  ];

  const updates = {};
  for (const field of allowedFields) {
    if (req.body[field] !== undefined) {
      updates[field] = req.body[field];
    }
  }

  const staff = await Staff.findByIdAndUpdate(id, updates, {
    new: true,
    runValidators: true
  }).populate('assignedServices', 'serviceName price durationMinutes');

  res.status(200).json({
    success: true,
    message: 'Staff profile updated successfully.',
    staff
  });
});

/**
 * @route   DELETE /api/staff/:id
 * @desc    Deactivate a staff member
 * @access  Protected (Shopkeeper / Admin)
 */
const deleteStaff = asyncHandler(async (req, res, next) => {
  const { id } = req.params;

  const existingStaff = await Staff.findById(id);
  if (!existingStaff) {
    return next(new AppError('Staff member not found with requested ID.', 404));
  }

  // Multi-tenant Ownership Verification: Shopkeeper must own the parent salon
  if (req.user.role !== 'admin') {
    const salon = await Salon.findById(existingStaff.salonId);
    const ownerId = salon?.ownerId?._id || salon?.ownerId;
    if (!salon || !ownerId || ownerId.toString() !== req.user._id.toString()) {
      return next(new AppError('Forbidden: You can only delete staff belonging to your own salon.', 403));
    }
  }

  const staff = await Staff.findByIdAndUpdate(id, { isActive: false }, { new: true });

  res.status(200).json({
    success: true,
    message: 'Staff member deactivated successfully.'
  });
});

/**
 * @route   GET /api/salons/:salonId/services/:serviceId/staff
 * @desc    Get staff members qualified/available for a specific service
 * @access  Public
 */
const getStaffForService = asyncHandler(async (req, res, next) => {
  const { salonId, serviceId } = req.params;

  // 1. Verify service belongs to this salon
  const service = await Service.findOne({ _id: serviceId, salonId, isActive: true });
  if (!service) {
    return next(new AppError('Service not found or does not belong to the selected salon.', 404));
  }

  // 2. Find active staff in this salon who have this service assigned or all-inclusive
  const staff = await Staff.find({
    salonId,
    isActive: true,
    $or: [
      { assignedServices: serviceId },
      { assignedServices: { $exists: true, $size: 0 } },
      { assignedServices: { $exists: false } }
    ]
  }).select('name roleTitle workingSchedule breaks weeklyHolidays phone');

  res.status(200).json({
    success: true,
    salonId,
    service: {
      _id: service._id,
      serviceName: service.serviceName,
      price: service.price,
      durationMinutes: service.durationMinutes,
      category: service.category
    },
    count: staff.length,
    staff
  });
});

module.exports = {
  getSalonStaff,
  getStaffForService,
  createStaff,
  updateStaff,
  deleteStaff
};
