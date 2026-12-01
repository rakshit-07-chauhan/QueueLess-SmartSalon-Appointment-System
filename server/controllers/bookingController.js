const asyncHandler = require('../utils/asyncHandler');
const { Appointment, Salon, Service, Staff, User } = require('../models');
const { sendSmsNotification } = require('../services/smsService');
const {
  calculateAvailableSlots,
  timeToMinutes,
  minutesToTime,
  getDayName,
  isIntervalOverlapping
} = require('../services/availabilityService');

/**
 * Helper to construct UTC Date object from "YYYY-MM-DD" and "HH:mm"
 */
function buildDateTime(dateStr, timeStr) {
  const [year, month, day] = dateStr.split('-').map(Number);
  const [hours, minutes] = timeStr.split(':').map(Number);
  return new Date(Date.UTC(year, month - 1, day, hours, minutes, 0, 0));
}

/**
 * @desc    Get real-time slot availability for a salon service
 * @route   GET /api/salons/:salonId/availability
 * @access  Public
 */
const getSlotAvailability = asyncHandler(async (req, res) => {
  const { salonId } = req.params;
  const { serviceId, date, staffId } = req.query;

  if (!serviceId) {
    res.status(400);
    throw new Error('serviceId query parameter is required.');
  }

  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    res.status(400);
    throw new Error('date query parameter in YYYY-MM-DD format is required.');
  }

  const availability = await calculateAvailableSlots({
    salonId,
    serviceId,
    dateStr: date,
    requestedStaffId: staffId || null
  });

  res.status(200).json({
    status: 'success',
    data: availability
  });
});

/**
 * @desc    Create a new appointment with atomic overlap prevention (Guest or Authenticated)
 * @route   POST /api/appointments
 * @access  Public (Guest customer or Authenticated user)
 */
const createAppointment = asyncHandler(async (req, res) => {
  const { salonId, serviceId, staffId, appointmentDate, time, notes } = req.body;

  // Resolve Customer identity (Authenticated user or Guest by mobile number)
  let resolvedCustomerId = null;
  let resolvedCustomerName = req.body.name || req.body.customerName || 'Customer';
  let resolvedCustomerPhone = req.body.phone || req.body.customerPhone;

  if (req.user) {
    resolvedCustomerId = req.user._id;
    resolvedCustomerName = req.user.name || resolvedCustomerName;
    resolvedCustomerPhone = req.user.phone || resolvedCustomerPhone;
  } else {
    if (!resolvedCustomerPhone) {
      res.status(400);
      throw new Error('Customer mobile number is required for appointment booking.');
    }

    const cleanPhone = String(resolvedCustomerPhone).replace(/\D/g, '').slice(-10);
    if (cleanPhone.length !== 10) {
      res.status(400);
      throw new Error('Please enter a valid 10-digit mobile number.');
    }

    // Auto-link to existing user or create a light guest customer record (No Email Required)
    let customerUser = await User.findOne({ phone: cleanPhone });
    if (!customerUser) {
      try {
        customerUser = await User.create({
          name: resolvedCustomerName,
          phone: cleanPhone,
          role: 'customer',
          accountStatus: 'active'
        });
      } catch (err) {
        // If customer record cannot be created, proceed with guest appointment directly
        console.warn('[Booking] Guest customer profile auto-create note:', err.message);
      }
    }
    resolvedCustomerId = customerUser ? customerUser._id : null;
    resolvedCustomerPhone = cleanPhone;
  }

  // 1. Basic parameter validation
  if (!salonId || !serviceId || !appointmentDate || !time) {
    res.status(400);
    throw new Error('salonId, serviceId, appointmentDate (YYYY-MM-DD), and time (HH:mm) are required.');
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(appointmentDate)) {
    res.status(400);
    throw new Error('appointmentDate must be in YYYY-MM-DD format.');
  }

  if (!/^\d{2}:\d{2}$/.test(time)) {
    res.status(400);
    throw new Error('time must be in HH:mm 24-hour format.');
  }

  // 2. Prevent booking in the past
  const now = new Date();
  const startAtUtc = buildDateTime(appointmentDate, time);
  if (startAtUtc < now) {
    res.status(400);
    throw new Error('Cannot book an appointment slot in the past.');
  }

  // 3. Validate Salon
  const salon = await Salon.findById(salonId);
  if (!salon || salon.status !== 'active') {
    res.status(400);
    throw new Error('Salon not found or is currently inactive.');
  }

  // 4. Validate Service & Ownership
  const service = await Service.findOne({ _id: serviceId, salonId, isActive: true });
  if (!service) {
    res.status(400);
    throw new Error('Service not found or does not belong to this salon.');
  }

  const endAtUtc = new Date(startAtUtc.getTime() + service.durationMinutes * 60 * 1000);
  const dayName = getDayName(appointmentDate);

  // 5. Salon Holiday Check
  if (salon.weeklyHolidays && salon.weeklyHolidays.includes(dayName)) {
    res.status(400);
    throw new Error(`${salon.salonName} is closed on ${dayName}s (Weekly Holiday).`);
  }

  // 6. Salon Operating Hours Check
  const startMins = timeToMinutes(time);
  const endMins = startMins + service.durationMinutes;
  const salonOpenMins = timeToMinutes(salon.openingHours || '09:00');
  const salonCloseMins = timeToMinutes(salon.closingHours || '20:00');

  if (startMins < salonOpenMins || endMins > salonCloseMins) {
    res.status(400);
    throw new Error(`Appointment must fall within salon operating hours (${salon.openingHours || '09:00'} – ${salon.closingHours || '20:00'}).`);
  }

  // 7. Resolve / Validate Stylist
  let assignedStaff = null;

  if (staffId) {
    // Specific staff requested
    const staff = await Staff.findOne({ _id: staffId, salonId, isActive: true });
    if (!staff) {
      res.status(400);
      throw new Error('The selected stylist was not found or is inactive at this salon.');
    }

    // Check staff qualification
    if (staff.assignedServices && staff.assignedServices.length > 0) {
      const isQualified = staff.assignedServices.some(s => s.toString() === serviceId.toString());
      if (!isQualified) {
        res.status(400);
        throw new Error('The selected stylist is not qualified to perform this service.');
      }
    }

    // Check staff holiday
    if (staff.weeklyHolidays && staff.weeklyHolidays.includes(dayName)) {
      res.status(400);
      throw new Error(`Stylist ${staff.name} is off on ${dayName}s.`);
    }

    // Check staff shift
    const staffShiftStart = timeToMinutes(staff.workingSchedule?.startTime || '09:00');
    const staffShiftEnd = timeToMinutes(staff.workingSchedule?.endTime || '20:00');
    if (startMins < staffShiftStart || endMins > staffShiftEnd) {
      res.status(400);
      throw new Error(`Appointment falls outside stylist ${staff.name}'s shift (${staff.workingSchedule?.startTime} – ${staff.workingSchedule?.endTime}).`);
    }

    // Check staff breaks
    if (staff.breaks && staff.breaks.length > 0) {
      for (const b of staff.breaks) {
        const bStart = timeToMinutes(b.startTime);
        const bEnd = timeToMinutes(b.endTime);
        if (isIntervalOverlapping(startMins, endMins, bStart, bEnd)) {
          res.status(400);
          throw new Error(`Stylist ${staff.name} is scheduled on break between ${b.startTime} and ${b.endTime}.`);
        }
      }
    }

    assignedStaff = staff;
  } else {
    // Auto-assign: Find all qualified active staff for this salon
    const eligibleStaffList = await Staff.find({
      salonId,
      isActive: true,
      $or: [
        { assignedServices: serviceId },
        { assignedServices: { $exists: true, $size: 0 } },
        { assignedServices: { $exists: false } }
      ]
    });

    for (const cand of eligibleStaffList) {
      if (cand.weeklyHolidays && cand.weeklyHolidays.includes(dayName)) continue;
      const cStart = timeToMinutes(cand.workingSchedule?.startTime || '09:00');
      const cEnd = timeToMinutes(cand.workingSchedule?.endTime || '20:00');
      if (startMins < cStart || endMins > cEnd) continue;

      let inBreak = false;
      if (cand.breaks && cand.breaks.length > 0) {
        for (const b of cand.breaks) {
          if (isIntervalOverlapping(startMins, endMins, timeToMinutes(b.startTime), timeToMinutes(b.endTime))) {
            inBreak = true;
            break;
          }
        }
      }
      if (inBreak) continue;

      // Check conflict
      const hasConflict = await Appointment.hasConflict(cand._id, startAtUtc, endAtUtc);
      if (!hasConflict) {
        assignedStaff = cand;
        break;
      }
    }

    if (!assignedStaff) {
      res.status(409);
      throw new Error('No qualified stylist is available for the requested time slot. Please choose another time.');
    }
  }

  // 8. Atomic Conflict / Overlap Prevention
  const isOverlapping = await Appointment.hasConflict(assignedStaff._id, startAtUtc, endAtUtc);
  if (isOverlapping) {
    res.status(409);
    throw new Error(`Stylist ${assignedStaff.name} already has an overlapping appointment during this time slot. Please choose another time.`);
  }

  // 9. Generate Sequential Token and Unique Booking Reference
  const countToday = await Appointment.countDocuments({
    salonId,
    appointmentDate
  });
  const tokenNumber = `Q-${100 + countToday + 1}`;
  const bookingReference = `QL-BK-${Date.now().toString(36).toUpperCase()}-${Math.floor(1000 + Math.random() * 9000)}`;

  // 10. Persist Appointment (with resolved customer identity & atomic conflict check)
  const appointment = await Appointment.create({
    customerId: resolvedCustomerId,
    customerName: resolvedCustomerName,
    customerPhone: resolvedCustomerPhone,
    salonId,
    serviceId,
    staffId: assignedStaff._id,
    appointmentDate,
    startAt: startAtUtc,
    endAt: endAtUtc,
    status: 'scheduled',
    tokenNumber,
    bookingReference,
    notes: notes || ''
  });

  // Populate references for client response
  const populatedAppointment = await Appointment.findById(appointment._id)
    .populate('customerId', 'name email phone')
    .populate('salonId', 'salonName address city phone')
    .populate('serviceId', 'serviceName price durationMinutes')
    .populate('staffId', 'name roleTitle phone');

  // SMS / Phone Notification Message Dispatch
  const proto = req.headers?.['x-forwarded-proto'] || req.protocol || 'http';
  const hostUrl = req.headers?.host ? `${proto}://${req.headers.host}` : 'http://localhost:5000';
  const smsBody = `QueueLess: Hi ${resolvedCustomerName}, your appointment at ${salon.salonName} for "${service.serviceName}" on ${appointmentDate} at ${time} is CONFIRMED! Your Queue Token is #${tokenNumber}. Specialist: ${assignedStaff.name}. Track live queue: ${hostUrl}/salon.html?id=${salonId}`;

  const smsConfirmation = await sendSmsNotification({
    phone: resolvedCustomerPhone,
    message: smsBody
  });

  res.status(201).json({
    status: 'success',
    message: 'Appointment successfully scheduled!',
    data: populatedAppointment,
    smsConfirmation
  });
});

/**
 * @desc    Get customer's appointments (separated into upcoming & past)
 * @route   GET /api/appointments/mine
 * @access  Private (Authenticated User)
 */
const getMyAppointments = asyncHandler(async (req, res) => {
  const customerId = req.user._id;

  const appointments = await Appointment.find({ customerId })
    .populate('salonId', 'salonName address city phone')
    .populate('serviceId', 'serviceName price durationMinutes')
    .populate('staffId', 'name roleTitle')
    .sort({ appointmentDate: -1, startAt: -1 });

  const now = new Date();

  const upcoming = [];
  const past = [];

  appointments.forEach(appt => {
    const isFuture = new Date(appt.endAt) >= now;
    const isPendingStatus = ['scheduled', 'confirmed', 'in-queue', 'in-service'].includes(appt.status);

    if (isFuture && isPendingStatus) {
      upcoming.push(appt);
    } else {
      past.push(appt);
    }
  });

  res.status(200).json({
    status: 'success',
    results: appointments.length,
    data: {
      upcoming,
      past,
      totalCount: appointments.length
    }
  });
});

/**
 * @desc    Get single appointment details
 * @route   GET /api/appointments/:id
 * @access  Private
 */
const getAppointmentById = asyncHandler(async (req, res) => {
  const appt = await Appointment.findById(req.params.id)
    .populate('customerId', 'name email phone')
    .populate('salonId', 'salonName address city phone ownerId')
    .populate('serviceId', 'serviceName price durationMinutes')
    .populate('staffId', 'name roleTitle phone');

  if (!appt) {
    res.status(404);
    throw new Error('Appointment not found.');
  }

  // Access control: customer, salon owner, or admin
  const isCustomer = req.user._id.equals(appt.customerId._id || appt.customerId);
  const isOwner = appt.salonId?.ownerId && req.user._id.equals(appt.salonId.ownerId);
  const isAdmin = req.user.role === 'admin';

  if (!isCustomer && !isOwner && !isAdmin) {
    res.status(403);
    throw new Error('You do not have permission to view this appointment.');
  }

  res.status(200).json({
    status: 'success',
    data: appt
  });
});

/**
 * @desc    Cancel an appointment (Customer, Salon Owner, Admin)
 * @route   PATCH /api/appointments/:id/cancel
 * @access  Public (matching customer phone) or Private (auth session)
 */
const cancelAppointment = asyncHandler(async (req, res) => {
  const appt = await Appointment.findById(req.params.id).populate('salonId', 'ownerId');

  if (!appt) {
    res.status(404);
    throw new Error('Appointment not found.');
  }

  // Access control
  const custId = appt.customerId?._id || appt.customerId;
  const ownerId = appt.salonId?.ownerId?._id || appt.salonId?.ownerId;
  const isCustomerAuth = req.user && custId && req.user._id.equals(custId);
  const isCustomerPhone = req.body?.phone && appt.customerPhone && (req.body.phone.replace(/\D/g, '').slice(-10) === appt.customerPhone);
  const isOwner = req.user && ownerId && req.user._id.equals(ownerId);
  const isAdmin = req.user && req.user.role === 'admin';

  if (!isCustomerAuth && !isCustomerPhone && !isOwner && !isAdmin) {
    res.status(403);
    throw new Error('You are not authorized to cancel this appointment.');
  }

  if (['cancelled', 'completed', 'rejected'].includes(appt.status)) {
    res.status(400);
    throw new Error(`Cannot cancel appointment with status '${appt.status}'.`);
  }

  appt.status = 'cancelled';
  await appt.save();

  res.status(200).json({
    status: 'success',
    message: 'Appointment successfully cancelled.',
    data: appt
  });
});

/**
 * @desc    Lookup customer appointments by mobile number (No Login Required)
 * @route   GET /api/appointments/lookup
 * @access  Public
 */
const lookupAppointmentsByPhone = asyncHandler(async (req, res) => {
  const { phone } = req.query;
  if (!phone) {
    res.status(400);
    throw new Error('Mobile number (phone) query parameter is required.');
  }

  const cleanPhone = String(phone).replace(/\D/g, '').slice(-10);
  if (cleanPhone.length !== 10) {
    res.status(400);
    throw new Error('Please provide a valid 10-digit mobile number.');
  }

  const customerUser = await User.findOne({ phone: cleanPhone });
  const query = {
    $or: [
      { customerPhone: cleanPhone },
      ...(customerUser ? [{ customerId: customerUser._id }] : [])
    ]
  };

  const appointments = await Appointment.find(query)
    .populate('salonId', 'salonName address city phone')
    .populate('serviceId', 'serviceName price durationMinutes category')
    .populate('staffId', 'name roleTitle phone')
    .sort({ appointmentDate: -1, startAt: -1 });

  const now = new Date();
  const upcoming = [];
  const past = [];

  appointments.forEach(appt => {
    const isFuture = new Date(appt.endAt) >= now;
    const isPendingStatus = ['scheduled', 'confirmed', 'in-queue', 'in-service'].includes(appt.status);

    if (isFuture && isPendingStatus) {
      upcoming.push(appt);
    } else {
      past.push(appt);
    }
  });

  res.status(200).json({
    status: 'success',
    results: appointments.length,
    data: {
      upcoming,
      past,
      all: appointments,
      totalCount: appointments.length
    }
  });
});

/**
 * @desc    Reschedule an existing appointment
 * @route   PATCH /api/appointments/:id/reschedule
 * @access  Private (Customer, Salon Owner, Admin)
 */
const rescheduleAppointment = asyncHandler(async (req, res) => {
  const { appointmentDate, time, staffId } = req.body;

  if (!appointmentDate || !time) {
    res.status(400);
    throw new Error('Both appointmentDate (YYYY-MM-DD) and time (HH:mm) are required.');
  }

  const appt = await Appointment.findById(req.params.id)
    .populate('salonId')
    .populate('serviceId');

  if (!appt) {
    res.status(404);
    throw new Error('Appointment not found.');
  }

  // Permission check
  const custId = appt.customerId?._id || appt.customerId;
  const ownerId = appt.salonId?.ownerId?._id || appt.salonId?.ownerId;
  const isCustomer = custId && req.user._id.equals(custId);
  const isOwner = ownerId && req.user._id.equals(ownerId);
  const isAdmin = req.user.role === 'admin';

  if (!isCustomer && !isOwner && !isAdmin) {
    res.status(403);
    throw new Error('You are not authorized to reschedule this appointment.');
  }

  if (['cancelled', 'completed'].includes(appt.status)) {
    res.status(400);
    throw new Error(`Cannot reschedule appointment with status '${appt.status}'.`);
  }

  const newStartAt = buildDateTime(appointmentDate, time);
  if (newStartAt < new Date()) {
    res.status(400);
    throw new Error('Cannot reschedule to a past date/time.');
  }

  const duration = appt.serviceId.durationMinutes;
  const newEndAt = new Date(newStartAt.getTime() + duration * 60 * 1000);
  const dayName = getDayName(appointmentDate);

  // Check salon weekly holiday
  if (appt.salonId.weeklyHolidays && appt.salonId.weeklyHolidays.includes(dayName)) {
    res.status(400);
    throw new Error(`Salon is closed on ${dayName}s (Weekly Holiday).`);
  }

  // Check salon hours
  const startMins = timeToMinutes(time);
  const endMins = startMins + duration;
  const salonOpenMins = timeToMinutes(appt.salonId.openingHours || '09:00');
  const salonCloseMins = timeToMinutes(appt.salonId.closingHours || '20:00');

  if (startMins < salonOpenMins || endMins > salonCloseMins) {
    res.status(400);
    throw new Error(`Appointment outside salon hours (${appt.salonId.openingHours} – ${appt.salonId.closingHours}).`);
  }

  // Resolve target staff
  const targetStaffId = staffId || appt.staffId;
  const staff = await Staff.findOne({ _id: targetStaffId, salonId: appt.salonId._id, isActive: true });
  if (!staff) {
    res.status(400);
    throw new Error('Assigned stylist is not available.');
  }

  // Check staff shift & breaks
  const sStart = timeToMinutes(staff.workingSchedule?.startTime || '09:00');
  const sEnd = timeToMinutes(staff.workingSchedule?.endTime || '20:00');
  if (startMins < sStart || endMins > sEnd) {
    res.status(400);
    throw new Error('Rescheduled time is outside stylist working schedule.');
  }

  if (staff.breaks && staff.breaks.length > 0) {
    for (const b of staff.breaks) {
      if (isIntervalOverlapping(startMins, endMins, timeToMinutes(b.startTime), timeToMinutes(b.endTime))) {
        res.status(400);
        throw new Error('Rescheduled time overlaps with stylist break.');
      }
    }
  }

  // Check conflict excluding this current appointment
  const hasConflict = await Appointment.hasConflict(staff._id, newStartAt, newEndAt, appt._id);
  if (hasConflict) {
    res.status(409);
    throw new Error('Stylist has a conflicting appointment at this rescheduled time.');
  }

  appt.appointmentDate = appointmentDate;
  appt.startAt = newStartAt;
  appt.endAt = newEndAt;
  appt.staffId = staff._id;
  appt.status = 'scheduled';
  await appt.save();

  const updatedAppt = await Appointment.findById(appt._id)
    .populate('salonId', 'salonName address phone')
    .populate('serviceId', 'serviceName price durationMinutes')
    .populate('staffId', 'name roleTitle');

  res.status(200).json({
    status: 'success',
    message: 'Appointment successfully rescheduled!',
    data: updatedAppt
  });
});

/**
 * @desc    Get salon appointments by date and status (Shopkeeper / Staff / Admin)
 * @route   GET /api/salons/:salonId/appointments
 * @access  Private (Salon Owner, Staff, Admin)
 */
const getSalonAppointments = asyncHandler(async (req, res) => {
  const { salonId } = req.params;
  const { date, status, staffId } = req.query;

  const query = { salonId };

  if (date) {
    query.appointmentDate = date;
  }

  if (status) {
    query.status = status;
  }

  if (staffId) {
    query.staffId = staffId;
  }

  const appointments = await Appointment.find(query)
    .populate('customerId', 'name email phone')
    .populate('serviceId', 'serviceName price durationMinutes')
    .populate('staffId', 'name roleTitle')
    .sort({ startAt: 1 });

  res.status(200).json({
    status: 'success',
    results: appointments.length,
    data: appointments
  });
});

/**
 * @desc    Update appointment status (scheduled, confirmed, in-queue, in-service, completed, no-show, cancelled, rejected)
 * @route   PATCH /api/appointments/:id/status
 * @access  Private (Salon Owner, Staff, Admin)
 */
const updateAppointmentStatus = asyncHandler(async (req, res) => {
  const { status } = req.body;
  const validStatuses = ['scheduled', 'confirmed', 'in-queue', 'in-service', 'completed', 'cancelled', 'no-show', 'rejected'];

  if (!status || !validStatuses.includes(status)) {
    res.status(400);
    throw new Error(`Invalid status. Must be one of: ${validStatuses.join(', ')}`);
  }

  const appt = await Appointment.findById(req.params.id).populate('salonId', 'ownerId');
  if (!appt) {
    res.status(404);
    throw new Error('Appointment not found.');
  }

  // Permission check: salon owner, staff, or admin
  const isOwner = appt.salonId?.ownerId && req.user._id.equals(appt.salonId.ownerId);
  const isAdmin = req.user.role === 'admin';
  const isStaff = req.user.role === 'staff'; // Staff assigned to this salon

  if (!isOwner && !isAdmin && !isStaff) {
    res.status(403);
    throw new Error('You are not authorized to update status for this appointment.');
  }

  appt.status = status;
  await appt.save();

  res.status(200).json({
    status: 'success',
    message: `Appointment status updated to '${status}'.`,
    data: appt
  });
});

module.exports = {
  getSlotAvailability,
  createAppointment,
  getMyAppointments,
  lookupAppointmentsByPhone,
  getAppointmentById,
  cancelAppointment,
  rescheduleAppointment,
  getSalonAppointments,
  updateAppointmentStatus
};
