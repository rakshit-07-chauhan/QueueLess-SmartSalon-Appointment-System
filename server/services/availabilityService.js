/**
 * QueueLess Availability Service
 * Computes actual unoccupied time slots based on salon hours, holidays, service duration,
 * staff shift boundaries, breaks, and existing active appointments.
 */

const { Salon, Service, Staff, Appointment } = require('../models');

/**
 * Convert "HH:mm" 24h string to total minutes from midnight
 * @param {string} timeStr - e.g. "10:30"
 * @returns {number} minutes - e.g. 630
 */
function timeToMinutes(timeStr) {
  if (!timeStr || typeof timeStr !== 'string') return 0;
  const [hours, minutes] = timeStr.split(':').map(Number);
  return hours * 60 + minutes;
}

/**
 * Convert total minutes from midnight back to "HH:mm" 24h string
 * @param {number} totalMinutes - e.g. 630
 * @returns {string} timeStr - e.g. "10:30"
 */
function minutesToTime(totalMinutes) {
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  const pad = (n) => (n < 10 ? `0${n}` : `${n}`);
  return `${pad(hours)}:${pad(minutes)}`;
}

/**
 * Get day name for a "YYYY-MM-DD" date string
 * @param {string} dateStr 
 * @returns {string} e.g. "Monday"
 */
function getDayName(dateStr) {
  const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const [year, month, day] = dateStr.split('-').map(Number);
  const dateObj = new Date(year, month - 1, day);
  return days[dateObj.getDay()];
}

/**
 * Check if two time intervals [start1, end1] and [start2, end2] in minutes overlap
 */
function isIntervalOverlapping(start1, end1, start2, end2) {
  return start1 < end2 && end1 > start2;
}

/**
 * Calculate available slots for a salon, service, and date
 * @param {object} params
 * @param {string} params.salonId
 * @param {string} params.serviceId
 * @param {string} params.dateStr - "YYYY-MM-DD"
 * @param {string} [params.requestedStaffId] - Optional specific staff preferred
 * @param {number} [params.slotStepMinutes=15] - Interval between candidate slots
 */
async function calculateAvailableSlots({
  salonId,
  serviceId,
  dateStr,
  requestedStaffId = null,
  slotStepMinutes = 15
}) {
  // 1. Fetch Salon Details
  const salon = await Salon.findById(salonId);
  if (!salon || salon.status !== 'active') {
    throw new Error('Salon not found or currently inactive.');
  }

  // 2. Fetch Service Details
  const service = await Service.findOne({ _id: serviceId, salonId, isActive: true });
  if (!service) {
    throw new Error('Service not found or does not belong to this salon.');
  }

  const dayName = getDayName(dateStr);
  const isHoliday = salon.weeklyHolidays && salon.weeklyHolidays.includes(dayName);

  if (isHoliday) {
    return {
      date: dateStr,
      dayName,
      isHoliday: true,
      message: `${salon.salonName} is closed on ${dayName}s (Weekly Holiday).`,
      serviceDuration: service.durationMinutes,
      availableSlots: []
    };
  }

  // 3. Find Eligible Staff Members
  const staffQuery = {
    salonId,
    isActive: true,
    $or: [
      { assignedServices: serviceId },
      { assignedServices: { $exists: true, $size: 0 } },
      { assignedServices: { $exists: false } }
    ]
  };

  if (requestedStaffId) {
    staffQuery._id = requestedStaffId;
  }

  const eligibleStaff = await Staff.find(staffQuery);

  if (eligibleStaff.length === 0) {
    return {
      date: dateStr,
      dayName,
      isHoliday: false,
      message: 'No qualified stylists found for this service.',
      serviceDuration: service.durationMinutes,
      availableSlots: []
    };
  }

  // 4. Fetch Existing Active Appointments for this Salon on Date
  const existingAppointments = await Appointment.find({
    salonId,
    appointmentDate: dateStr,
    status: { $in: ['scheduled', 'confirmed', 'in-queue', 'in-service'] }
  });

  // Map appointments to staff minutes intervals for fast collision checks
  const appointmentsByStaff = {};
  for (const appt of existingAppointments) {
    const sId = appt.staffId.toString();
    if (!appointmentsByStaff[sId]) {
      appointmentsByStaff[sId] = [];
    }

    // Extract time in minutes from UTC timestamps
    const startObj = new Date(appt.startAt);
    const endObj = new Date(appt.endAt);
    
    // Get hours & mins
    const startMins = startObj.getUTCHours() * 60 + startObj.getUTCMinutes();
    const endMins = endObj.getUTCHours() * 60 + endObj.getUTCMinutes();

    appointmentsByStaff[sId].push({ startMins, endMins });
  }

  // 5. Generate Candidate Time Slots
  const salonOpenMins = timeToMinutes(salon.openingHours || '09:00');
  const salonCloseMins = timeToMinutes(salon.closingHours || '20:00');
  const duration = service.durationMinutes;

  const availableSlots = [];

  // If date is today, exclude times in the past (+ 15 min buffer)
  const now = new Date();
  const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const isToday = dateStr === todayStr;
  const currentMinutesToday = now.getHours() * 60 + now.getMinutes() + 15;

  for (let slotStart = salonOpenMins; slotStart + duration <= salonCloseMins; slotStart += slotStepMinutes) {
    const slotEnd = slotStart + duration;

    // Skip past slots for today
    if (isToday && slotStart < currentMinutesToday) {
      continue;
    }

    // Determine which staff members are free during this exact slot [slotStart, slotEnd]
    const freeStaffForSlot = [];

    for (const staff of eligibleStaff) {
      const sId = staff._id.toString();

      // Check staff weekly holiday
      if (staff.weeklyHolidays && staff.weeklyHolidays.includes(dayName)) {
        continue;
      }

      // Check staff shift boundaries
      const staffShiftStart = timeToMinutes(staff.workingSchedule?.startTime || '09:00');
      const staffShiftEnd = timeToMinutes(staff.workingSchedule?.endTime || '20:00');

      if (slotStart < staffShiftStart || slotEnd > staffShiftEnd) {
        continue;
      }

      // Check staff breaks
      let hasBreakConflict = false;
      if (staff.breaks && staff.breaks.length > 0) {
        for (const b of staff.breaks) {
          const bStart = timeToMinutes(b.startTime);
          const bEnd = timeToMinutes(b.endTime);
          if (isIntervalOverlapping(slotStart, slotEnd, bStart, bEnd)) {
            hasBreakConflict = true;
            break;
          }
        }
      }
      if (hasBreakConflict) {
        continue;
      }

      // Check existing appointments conflict
      const staffBookings = appointmentsByStaff[sId] || [];
      let hasBookingConflict = false;
      for (const booking of staffBookings) {
        if (isIntervalOverlapping(slotStart, slotEnd, booking.startMins, booking.endMins)) {
          hasBookingConflict = true;
          break;
        }
      }
      if (hasBookingConflict) {
        continue;
      }

      // Staff member is free and qualified!
      freeStaffForSlot.push({
        _id: staff._id,
        name: staff.name,
        roleTitle: staff.roleTitle
      });
    }

    // If at least one staff member is free (or the requested staff member is free)
    if (freeStaffForSlot.length > 0) {
      availableSlots.push({
        time: minutesToTime(slotStart),
        endTime: minutesToTime(slotEnd),
        availableStaffCount: freeStaffForSlot.length,
        availableStaff: freeStaffForSlot
      });
    }
  }

  return {
    date: dateStr,
    dayName,
    isHoliday: false,
    service: {
      _id: service._id,
      serviceName: service.serviceName,
      price: service.price,
      durationMinutes: service.durationMinutes
    },
    salonHours: {
      openingHours: salon.openingHours,
      closingHours: salon.closingHours
    },
    totalSlotsFound: availableSlots.length,
    availableSlots
  };
}

module.exports = {
  calculateAvailableSlots,
  timeToMinutes,
  minutesToTime,
  getDayName,
  isIntervalOverlapping
};
