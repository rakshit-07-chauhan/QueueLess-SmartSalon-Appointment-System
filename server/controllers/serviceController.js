const { Service, Salon } = require('../models');
const AppError = require('../utils/appError');
const asyncHandler = require('../utils/asyncHandler');

/**
 * @route   GET /api/salons/:salonId/services
 * @desc    Get all active services for a salon
 * @access  Public
 */
const getSalonServices = asyncHandler(async (req, res, next) => {
  const { salonId } = req.params;
  const services = await Service.find({ salonId, isActive: true }).sort({ category: 1, price: 1 });

  res.status(200).json({
    success: true,
    count: services.length,
    services
  });
});

/**
 * @route   POST /api/salons/:salonId/services
 * @desc    Create a new service under a salon
 * @access  Protected (Shopkeeper / Admin)
 */
const createService = asyncHandler(async (req, res, next) => {
  const { salonId } = req.params;
  const { serviceName, category, description, price, durationMinutes, image } = req.body;

  if (!serviceName || price === undefined || !durationMinutes) {
    return next(new AppError('Service name, price, and duration in minutes are required.', 400));
  }

  const service = await Service.create({
    salonId,
    serviceName: serviceName.trim(),
    category: category || 'Hair',
    description: description ? description.trim() : '',
    price: parseFloat(price),
    durationMinutes: parseInt(durationMinutes, 10),
    image: image || '',
    isActive: true
  });

  res.status(201).json({
    success: true,
    message: 'Service added successfully!',
    service
  });
});

/**
 * @route   PATCH /api/services/:id
 * @desc    Update an existing service
 * @access  Protected (Shopkeeper / Admin)
 */
const updateService = asyncHandler(async (req, res, next) => {
  const { id } = req.params;

  const existingService = await Service.findById(id);
  if (!existingService) {
    return next(new AppError('Service not found with the requested ID.', 404));
  }

  // Multi-tenant Ownership Verification: Shopkeeper must own the parent salon
  if (req.user.role !== 'admin') {
    const salon = await Salon.findById(existingService.salonId);
    const ownerId = salon?.ownerId?._id || salon?.ownerId;
    if (!salon || !ownerId || ownerId.toString() !== req.user._id.toString()) {
      return next(new AppError('Forbidden: You can only edit services belonging to your own salon.', 403));
    }
  }

  const allowedFields = ['serviceName', 'category', 'description', 'price', 'durationMinutes', 'image', 'isActive'];

  const updates = {};
  for (const field of allowedFields) {
    if (req.body[field] !== undefined) {
      updates[field] = req.body[field];
    }
  }

  const service = await Service.findByIdAndUpdate(id, updates, {
    new: true,
    runValidators: true
  });

  res.status(200).json({
    success: true,
    message: 'Service updated successfully.',
    service
  });
});

/**
 * @route   DELETE /api/services/:id
 * @desc    Deactivate or remove a service
 * @access  Protected (Shopkeeper / Admin)
 */
const deleteService = asyncHandler(async (req, res, next) => {
  const { id } = req.params;

  const existingService = await Service.findById(id);
  if (!existingService) {
    return next(new AppError('Service not found with the requested ID.', 404));
  }

  // Multi-tenant Ownership Verification: Shopkeeper must own the parent salon
  if (req.user.role !== 'admin') {
    const salon = await Salon.findById(existingService.salonId);
    const ownerId = salon?.ownerId?._id || salon?.ownerId;
    if (!salon || !ownerId || ownerId.toString() !== req.user._id.toString()) {
      return next(new AppError('Forbidden: You can only delete services belonging to your own salon.', 403));
    }
  }

  // Soft-delete to preserve booking history integrity
  const service = await Service.findByIdAndUpdate(id, { isActive: false }, { new: true });

  res.status(200).json({
    success: true,
    message: 'Service deactivated successfully.'
  });
});

module.exports = {
  getSalonServices,
  createService,
  updateService,
  deleteService
};
