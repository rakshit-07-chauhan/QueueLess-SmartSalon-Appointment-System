/**
 * QueueLess Real-Time Queue Management Service
 * Coordinates daily token numbers, queue position recalculation, wait time estimation,
 * walk-ins, and Socket.IO real-time event broadcasting.
 */

const { QueueEntry, Salon, Service, Staff, Appointment } = require('../models');
const socketConfig = require('../config/socket');

// Daily atomic sequence tracker: `${salonId}:${dateStr}` -> highestNumber
const dailyTokenCounters = new Map();

/**
 * Get current date string 'YYYY-MM-DD'
 */
function getTodayDateString() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Generate a unique sequential token number for a salon on a given operating date
 * (e.g. "Q-101", "Q-102", ...)
 * Tokens are guaranteed unique within the salon and operating day.
 * @param {string} salonId 
 * @param {string} dateStr - 'YYYY-MM-DD'
 * @returns {Promise<string>}
 */
async function generateTokenNumber(salonId, dateStr) {
  const key = `${salonId.toString()}:${dateStr}`;

  let nextNum;
  if (!dailyTokenCounters.has(key)) {
    const existingCount = await QueueEntry.countDocuments({
      salonId,
      queueDate: dateStr
    });
    const current = dailyTokenCounters.has(key)
      ? dailyTokenCounters.get(key)
      : (100 + existingCount);
    nextNum = current + 1;
    dailyTokenCounters.set(key, nextNum);
  } else {
    nextNum = dailyTokenCounters.get(key) + 1;
    dailyTokenCounters.set(key, nextNum);
  }

  let candidateToken = `Q-${nextNum}`;

  // Collision safety against existing DB documents
  let collision = await QueueEntry.findOne({ salonId, queueDate: dateStr, tokenNumber: candidateToken });
  while (collision) {
    nextNum += 1;
    candidateToken = `Q-${nextNum}`;
    dailyTokenCounters.set(key, nextNum);
    collision = await QueueEntry.findOne({ salonId, queueDate: dateStr, tokenNumber: candidateToken });
  }

  return candidateToken;
}

/**
 * Add a customer (Appointment or Walk-In) into the live salon queue
 * @param {object} params
 */
async function addToQueue({
  salonId,
  appointmentId = null,
  customerId = null,
  customerName,
  customerPhone = '',
  serviceId = null,
  staffId = null,
  isWalkIn = false,
  notes = ''
}) {
  const salon = await Salon.findById(salonId);
  if (!salon || salon.status !== 'active') {
    throw new Error('Salon not found or currently inactive.');
  }

  const queueDate = getTodayDateString();

  // If appointment check-in, verify no duplicate queue entry
  if (appointmentId) {
    const existingEntry = await QueueEntry.findOne({ appointmentId });
    if (existingEntry) {
      return existingEntry;
    }
  }

  // Resolve service details
  let serviceName = 'General Grooming';
  let estimatedDurationMinutes = 30;
  if (serviceId) {
    const service = await Service.findOne({ _id: serviceId, salonId });
    if (service) {
      serviceName = service.serviceName;
      estimatedDurationMinutes = service.durationMinutes || 30;
    }
  }

  // Resolve staff details
  let staffName = 'Any Available Specialist';
  if (staffId) {
    const staff = await Staff.findOne({ _id: staffId, salonId, isActive: true });
    if (staff) {
      staffName = staff.name;
    }
  }

  // Generate unique token number for this salon and date
  const tokenNumber = await generateTokenNumber(salonId, queueDate);

  // Initial position is based on number of currently waiting entries
  const currentWaitingCount = await QueueEntry.countDocuments({
    salonId,
    queueDate,
    queueStatus: 'waiting'
  });

  const position = currentWaitingCount + 1;

  // Create queue entry
  const queueEntry = await QueueEntry.create({
    salonId,
    appointmentId,
    customerId,
    customerName,
    customerPhone: customerPhone || '',
    serviceId,
    serviceName,
    staffId,
    staffName,
    estimatedDurationMinutes,
    tokenNumber,
    queueDate,
    queueStatus: 'waiting',
    position,
    estimatedWaitMinutes: 0,
    isWalkIn,
    notes: notes || ''
  });

  // Link and update appointment status if applicable
  if (appointmentId) {
    await Appointment.findByIdAndUpdate(appointmentId, { status: 'in-queue' });
  }

  // Recalculate queue positions and wait times, and broadcast real-time events
  await recalculateQueuePositions(salonId, queueDate);

  return queueEntry;
}

/**
 * Recalculate positions and estimated waiting times for all waiting customers in a salon,
 * and broadcast real-time updates to the salon dashboard and each customer.
 * @param {string} salonId 
 * @param {string} queueDate 
 */
async function recalculateQueuePositions(salonId, queueDate) {
  // 1. Fetch currently serving/called services
  const inProgressEntries = await QueueEntry.find({
    salonId,
    queueDate,
    queueStatus: { $in: ['called', 'in-progress'] }
  });

  // 2. Fetch all waiting entries ordered by createdAt
  const waitingEntries = await QueueEntry.find({
    salonId,
    queueDate,
    queueStatus: 'waiting'
  }).sort({ createdAt: 1 });

  // Stylist busy tracking for accurate wait estimation
  const staffActiveMinutes = {};
  for (const serving of inProgressEntries) {
    const sId = serving.staffId ? serving.staffId.toString() : 'general';
    // Assume 15 minutes average remaining for currently serving
    staffActiveMinutes[sId] = Math.max(10, Math.floor(serving.estimatedDurationMinutes / 2));
  }

  // 3. Recalculate each waiting customer's position and wait time
  for (let i = 0; i < waitingEntries.length; i++) {
    const entry = waitingEntries[i];
    const newPosition = i + 1;

    const sId = entry.staffId ? entry.staffId.toString() : 'general';
    const currentWait = staffActiveMinutes[sId] || 0;

    entry.position = newPosition;
    entry.estimatedWaitMinutes = currentWait;
    await entry.save();

    // Accumulate time for subsequent customers assigned to this stylist
    staffActiveMinutes[sId] = currentWait + (entry.estimatedDurationMinutes || 30);

    // Personalized real-time emission to this specific customer
    socketConfig.emitCustomerQueueUpdate(entry.customerId, entry.tokenNumber, {
      tokenNumber: entry.tokenNumber,
      queueStatus: entry.queueStatus,
      position: entry.position,
      estimatedWaitMinutes: entry.estimatedWaitMinutes,
      serviceName: entry.serviceName,
      staffName: entry.staffName,
      customerName: entry.customerName
    });
  }

  // 4. Retrieve complete live queue state and broadcast to salon management dashboard
  const fullQueueState = await getSalonQueueState(salonId, queueDate);
  socketConfig.emitSalonQueueUpdated(salonId, fullQueueState);

  return fullQueueState;
}

/**
 * Update Queue Entry status (waiting, called, in-progress, completed, cancelled, no-show)
 * @param {string} queueEntryId 
 * @param {string} newStatus 
 * @param {object} user - Authenticated user performing action
 */
async function updateQueueStatus(queueEntryId, newStatus, user) {
  const validStatuses = ['waiting', 'called', 'in-progress', 'completed', 'cancelled', 'no-show'];
  if (!validStatuses.includes(newStatus)) {
    throw new Error(`Invalid queue status. Must be one of: ${validStatuses.join(', ')}`);
  }

  const entry = await QueueEntry.findById(queueEntryId);
  if (!entry) {
    throw new Error('Queue entry not found.');
  }

  const now = new Date();
  entry.queueStatus = newStatus;

  if (newStatus === 'called') {
    entry.calledAt = now;
  } else if (newStatus === 'in-progress') {
    entry.startedAt = now;
    entry.position = 0;
  } else if (['completed', 'cancelled', 'no-show'].includes(newStatus)) {
    if (newStatus === 'completed') {
      entry.completedAt = now;
    }
    entry.position = 0;
    entry.estimatedWaitMinutes = 0;
  }

  await entry.save();

  // Sync linked appointment status
  if (entry.appointmentId) {
    const statusMap = {
      'waiting': 'in-queue',
      'called': 'in-queue',
      'in-progress': 'in-service',
      'completed': 'completed',
      'cancelled': 'cancelled',
      'no-show': 'no-show'
    };
    await Appointment.findByIdAndUpdate(entry.appointmentId, {
      status: statusMap[newStatus] || 'in-queue'
    });
  }

  // Emit status change notification
  socketConfig.emitQueueStatusChanged(entry.salonId.toString(), {
    queueEntryId: entry._id,
    tokenNumber: entry.tokenNumber,
    newStatus,
    customerName: entry.customerName,
    staffName: entry.staffName
  });

  // Emit updated status directly to customer
  socketConfig.emitCustomerQueueUpdate(entry.customerId, entry.tokenNumber, {
    tokenNumber: entry.tokenNumber,
    queueStatus: entry.queueStatus,
    position: entry.position,
    estimatedWaitMinutes: entry.estimatedWaitMinutes,
    serviceName: entry.serviceName,
    staffName: entry.staffName,
    customerName: entry.customerName
  });

  // Recalculate remaining waiting queue
  await recalculateQueuePositions(entry.salonId.toString(), entry.queueDate);

  return entry;
}

/**
 * Retrieve complete Live Queue State for a salon
 * @param {string} salonId 
 * @param {string} [queueDate] 
 */
async function getSalonQueueState(salonId, queueDate = null) {
  const dateStr = queueDate || getTodayDateString();

  const entries = await QueueEntry.find({
    salonId,
    queueDate: dateStr
  }).sort({ createdAt: 1 });

  const waitingCustomers = [];
  const inProgressServices = [];
  const completedServices = [];
  let cancelledCount = 0;
  let noShowCount = 0;

  for (const e of entries) {
    if (e.queueStatus === 'waiting') {
      waitingCustomers.push(e);
    } else if (['called', 'in-progress'].includes(e.queueStatus)) {
      inProgressServices.push(e);
    } else if (e.queueStatus === 'completed') {
      completedServices.push(e);
    } else if (e.queueStatus === 'cancelled') {
      cancelledCount++;
    } else if (e.queueStatus === 'no-show') {
      noShowCount++;
    }
  }

  // Sort completed with most recently completed first
  completedServices.sort((a, b) => new Date(b.completedAt || b.updatedAt) - new Date(a.completedAt || a.updatedAt));

  // Determine current token being served
  const currentEntry = inProgressServices.length > 0 ? inProgressServices[0] : null;
  const currentToken = currentEntry ? currentEntry.tokenNumber : (waitingCustomers.length > 0 ? 'Queue Ready' : 'No Active Queue');

  // Determine next customer in line
  const nextEntry = waitingCustomers.length > 0 ? waitingCustomers[0] : null;

  return {
    salonId,
    queueDate: dateStr,
    currentToken,
    currentServing: currentEntry,
    nextCustomer: nextEntry,
    counts: {
      waiting: waitingCustomers.length,
      inProgress: inProgressServices.length,
      completed: completedServices.length,
      cancelled: cancelledCount,
      noShow: noShowCount,
      totalToday: entries.length
    },
    waitingCustomers,
    inProgressServices,
    completedServices
  };
}

/**
 * Add a Walk-In customer directly by shopkeeper / staff
 * @param {object} params
 */
async function addWalkInCustomer({
  salonId,
  customerName,
  customerPhone = '',
  serviceId,
  staffId = null,
  estimatedDurationMinutes = null,
  notes = ''
}) {
  if (!customerName || customerName.trim().length === 0) {
    throw new Error('Customer name is required for walk-in entry.');
  }

  // Verify staff availability if staff specified
  if (staffId) {
    const staff = await Staff.findOne({ _id: staffId, salonId, isActive: true });
    if (!staff) {
      throw new Error('Selected stylist not found or inactive at this salon.');
    }
  }

  return await addToQueue({
    salonId,
    customerName: customerName.trim(),
    customerPhone: customerPhone ? customerPhone.trim() : '',
    serviceId,
    staffId,
    isWalkIn: true,
    notes: notes ? notes.trim() : ''
  });
}

/**
 * Customer check-in for an existing scheduled appointment
 * @param {string} appointmentId 
 * @param {object} user 
 */
async function checkInAppointment(appointmentId, user) {
  const appointment = await Appointment.findById(appointmentId)
    .populate('customerId')
    .populate('serviceId')
    .populate('staffId')
    .populate('salonId');

  if (!appointment) {
    throw new Error('Appointment not found.');
  }

  if (appointment.status === 'cancelled') {
    throw new Error('Cannot check in for a cancelled appointment.');
  }

  const queueDate = getTodayDateString();

  return await addToQueue({
    salonId: appointment.salonId._id,
    appointmentId: appointment._id,
    customerId: appointment.customerId?._id || user._id,
    customerName: appointment.customerId?.name || 'Valued Customer',
    customerPhone: appointment.customerId?.phone || '',
    serviceId: appointment.serviceId?._id,
    staffId: appointment.staffId?._id,
    isWalkIn: false,
    notes: appointment.notes || ''
  });
}

module.exports = {
  getTodayDateString,
  generateTokenNumber,
  addToQueue,
  recalculateQueuePositions,
  updateQueueStatus,
  getSalonQueueState,
  addWalkInCustomer,
  checkInAppointment,
  dailyTokenCounters
};
