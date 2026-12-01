const asyncHandler = require('../utils/asyncHandler');
const { QueueEntry, Salon } = require('../models');
const {
  getTodayDateString,
  getSalonQueueState,
  addWalkInCustomer,
  updateQueueStatus,
  checkInAppointment
} = require('../services/queueService');

/**
 * @desc    Get complete live queue state for a salon
 * @route   GET /api/queue/:salonId/live
 * @access  Public / Shopkeeper
 */
const getLiveSalonQueue = asyncHandler(async (req, res) => {
  const { salonId } = req.params;
  const { date } = req.query;

  const queueDate = date || getTodayDateString();
  const state = await getSalonQueueState(salonId, queueDate);

  res.status(200).json({
    status: 'success',
    data: state
  });
});

/**
 * @desc    Add a walk-in customer directly to the live queue
 * @route   POST /api/queue/:salonId/walk-in
 * @access  Private (Shopkeeper, Staff, Admin)
 */
const createWalkIn = asyncHandler(async (req, res) => {
  const { salonId } = req.params;
  const { customerName, customerPhone, serviceId, staffId, notes } = req.body;

  if (!customerName || customerName.trim().length === 0) {
    res.status(400);
    throw new Error('Customer name is required for walk-in entry.');
  }

  const queueEntry = await addWalkInCustomer({
    salonId,
    customerName: customerName.trim(),
    customerPhone: customerPhone || '',
    serviceId: serviceId || null,
    staffId: staffId || null,
    notes: notes || ''
  });

  res.status(201).json({
    status: 'success',
    message: `Walk-in customer added to queue! Token: ${queueEntry.tokenNumber}`,
    data: queueEntry
  });
});

/**
 * @desc    Update queue entry status (waiting, called, in-progress, completed, cancelled, no-show)
 * @route   PATCH /api/queue/entry/:id/status
 * @access  Private (Shopkeeper, Staff, Admin)
 */
const updateEntryStatus = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { status } = req.body;

  const validStatuses = ['waiting', 'called', 'in-progress', 'completed', 'cancelled', 'no-show'];
  if (!status || !validStatuses.includes(status)) {
    res.status(400);
    throw new Error(`Invalid status. Must be one of: ${validStatuses.join(', ')}`);
  }

  const existingEntry = await QueueEntry.findById(id).populate('salonId');
  if (!existingEntry) {
    res.status(404);
    throw new Error('Queue entry not found.');
  }

  // Authorization check
  let salonOwnerId = existingEntry.salonId?.ownerId;
  if (!salonOwnerId) {
    const parentSalon = await Salon.findById(existingEntry.salonId);
    salonOwnerId = parentSalon?.ownerId;
  }
  const ownerId = salonOwnerId?._id || salonOwnerId;
  const isOwner = ownerId && req.user._id.equals(ownerId);
  const isAdmin = req.user.role === 'admin';
  const isStaff = req.user.role === 'staff';

  if (!isOwner && !isAdmin && !isStaff) {
    res.status(403);
    throw new Error('You do not have permission to manage this salon queue.');
  }

  const updatedEntry = await updateQueueStatus(id, status, req.user);

  res.status(200).json({
    status: 'success',
    message: `Queue entry status updated to '${status}'.`,
    data: updatedEntry
  });
});

/**
 * @desc    Check-in an existing appointment into the live queue
 * @route   POST /api/queue/check-in/:appointmentId
 * @access  Private (Customer, Salon Staff, Shopkeeper, Admin)
 */
const checkIn = asyncHandler(async (req, res) => {
  const { appointmentId } = req.params;

  const queueEntry = await checkInAppointment(appointmentId, req.user);

  res.status(200).json({
    status: 'success',
    message: `Successfully checked in to salon queue! Your token: ${queueEntry.tokenNumber}`,
    data: queueEntry
  });
});

/**
 * @desc    Customer lookup for queue position and estimated wait time by token
 * @route   GET /api/queue/status/:tokenNumber
 * @access  Public
 */
const getCustomerQueueStatus = asyncHandler(async (req, res) => {
  const { tokenNumber } = req.params;
  const { salonId } = req.query;

  const query = { tokenNumber };
  if (salonId) query.salonId = salonId;

  const entry = await QueueEntry.findOne(query)
    .populate('salonId', 'salonName address phone')
    .populate('serviceId', 'serviceName price durationMinutes')
    .populate('staffId', 'name roleTitle');

  if (!entry) {
    res.status(404);
    throw new Error(`Queue token '${tokenNumber}' not found.`);
  }

  res.status(200).json({
    status: 'success',
    data: {
      tokenNumber: entry.tokenNumber,
      queueStatus: entry.queueStatus,
      position: entry.position,
      estimatedWaitMinutes: entry.estimatedWaitMinutes,
      customerName: entry.customerName,
      serviceName: entry.serviceName,
      staffName: entry.staffName,
      salon: entry.salonId,
      calledAt: entry.calledAt,
      startedAt: entry.startedAt,
      completedAt: entry.completedAt
    }
  });
});

/**
 * @desc    Get active queue entry for logged-in customer
 * @route   GET /api/queue/my-active
 * @access  Private (Customer)
 */
const getMyActiveQueue = asyncHandler(async (req, res) => {
  const customerId = req.user._id;
  const today = getTodayDateString();

  const entry = await QueueEntry.findOne({
    customerId,
    queueDate: today,
    queueStatus: { $in: ['waiting', 'called', 'in-progress'] }
  })
    .populate('salonId', 'salonName address phone')
    .populate('serviceId', 'serviceName price durationMinutes')
    .populate('staffId', 'name roleTitle');

  res.status(200).json({
    status: 'success',
    data: entry || null
  });
});

module.exports = {
  getLiveSalonQueue,
  createWalkIn,
  updateEntryStatus,
  checkIn,
  getCustomerQueueStatus,
  getMyActiveQueue
};
