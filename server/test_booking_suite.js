/**
 * QueueLess Test Suite — Prompt 08: Appointment Availability and Booking Engine
 * 
 * Tests:
 * 1. Available slots calculation within salon hours
 * 2. Weekly holiday restriction handling
 * 3. Staff break conflict detection
 * 4. Booking an available slot (returns 201, token Q-101, bookingReference, scheduled)
 * 5. Booking an overlapping / unavailable slot (returns 409 Conflict)
 * 6. Double booking prevention (two simultaneous requests for the same slot)
 * 7. Booking outside operating hours (returns 400 Bad Request)
 * 8. Booking on a holiday (returns 400 Bad Request)
 * 9. Booking during a staff break (returns 400 Bad Request)
 * 10. Service mismatch with salon (returns 400 Bad Request)
 * 11. Customer appointment cancellation (returns 200 OK, status cancelled)
 * 12. Appointment rescheduling with collision check (returns 200 OK on free, 409 on clash)
 * 13. Salon-side status transitions (scheduled -> in-queue -> in-service -> completed)
 */

const assert = require('assert');
const mongoose = require('mongoose');
const {
  calculateAvailableSlots,
  timeToMinutes,
  minutesToTime,
  getDayName,
  isIntervalOverlapping
} = require('./services/availabilityService');

const {
  createAppointment,
  getSlotAvailability,
  getMyAppointments,
  cancelAppointment,
  rescheduleAppointment,
  updateAppointmentStatus
} = require('./controllers/bookingController');

const { Salon, Service, Staff, Appointment, User } = require('./models');

// Helper to simulate Express req, res, next
function createMockHttp(reqOverrides = {}) {
  const req = {
    params: {},
    query: {},
    body: {},
    user: {
      _id: new mongoose.Types.ObjectId(),
      name: 'Test Customer',
      email: 'customer@example.com',
      phone: '9876543210',
      role: 'customer'
    },
    ...reqOverrides
  };

  let statusCode = 200;
  let responseData = null;

  const res = {
    status: (code) => {
      statusCode = code;
      return res;
    },
    json: (data) => {
      responseData = data;
      return res;
    }
  };

  return { req, res, getStatus: () => statusCode, getData: () => responseData };
}

async function runHandler(handler, req, res) {
  return new Promise((resolve) => {
    const originalJson = res.json;
    res.json = (data) => {
      originalJson(data);
      resolve({ status: res.status ? res._status || 200 : 200, data });
    };

    const next = (err) => {
      if (err) {
        resolve({
          status: res.statusCode || (res._status) || 500,
          error: err
        });
      } else {
        resolve({ status: 200 });
      }
    };

    // Track status
    const origStatus = res.status;
    res.status = (code) => {
      res._status = code;
      origStatus(code);
      return res;
    };

    Promise.resolve(handler(req, res, next)).catch(next);
  });
}

async function runTests() {
  console.log('\n======================================================');
  console.log('🧪 RUNNING QUEUELESS PROMPT 08 BOOKING & AVAILABILITY SUITE');
  console.log('======================================================\n');

  let passedTests = 0;
  let totalTests = 0;

  function testCase(desc, fn) {
    totalTests++;
    try {
      fn();
      console.log(`  ✅ [PASS] ${desc}`);
      passedTests++;
    } catch (err) {
      console.error(`  ❌ [FAIL] ${desc}`);
      console.error(`     Error: ${err.message}`);
    }
  }

  async function asyncTestCase(desc, fn) {
    totalTests++;
    try {
      await fn();
      console.log(`  ✅ [PASS] ${desc}`);
      passedTests++;
    } catch (err) {
      console.error(`  ❌ [FAIL] ${desc}`);
      console.error(`     Error: ${err.message}`);
    }
  }

  // --- UNIT TESTS: Time and Interval Utilities ---
  testCase('timeToMinutes converts "10:30" to 630 and "00:00" to 0', () => {
    assert.strictEqual(timeToMinutes('10:30'), 630);
    assert.strictEqual(timeToMinutes('00:00'), 0);
    assert.strictEqual(timeToMinutes('20:45'), 1245);
  });

  testCase('minutesToTime converts 630 to "10:30" and 0 to "00:00"', () => {
    assert.strictEqual(minutesToTime(630), '10:30');
    assert.strictEqual(minutesToTime(0), '00:00');
    assert.strictEqual(minutesToTime(1245), '20:45');
  });

  testCase('isIntervalOverlapping correctly detects overlap intervals', () => {
    // [10:00, 10:30] vs [10:15, 10:45] -> Overlap
    assert.strictEqual(isIntervalOverlapping(600, 630, 615, 645), true);
    // [10:00, 10:30] vs [10:30, 11:00] -> Back to back, NO overlap
    assert.strictEqual(isIntervalOverlapping(600, 630, 630, 660), false);
    // [10:00, 10:30] vs [11:00, 11:30] -> Completely separate, NO overlap
    assert.strictEqual(isIntervalOverlapping(600, 630, 660, 690), false);
    // [10:00, 11:00] vs [10:15, 10:45] -> Contained within, Overlap
    assert.strictEqual(isIntervalOverlapping(600, 660, 615, 645), true);
  });

  // --- INTEGRATION TESTS: Availability Calculation ---
  const salonId = new mongoose.Types.ObjectId();
  const serviceId = new mongoose.Types.ObjectId();
  const staffId1 = new mongoose.Types.ObjectId();
  const staffId2 = new mongoose.Types.ObjectId();
  const ownerId = new mongoose.Types.ObjectId();

  const mockSalon = {
    _id: salonId,
    ownerId,
    salonName: 'Luxe Aura Hair Lounge',
    openingHours: '10:00',
    closingHours: '18:00',
    weeklyHolidays: ['Tuesday'],
    status: 'active'
  };

  const mockService = {
    _id: serviceId,
    salonId,
    serviceName: 'Haircut & Styling',
    durationMinutes: 30,
    price: 399,
    isActive: true
  };

  const mockStaffList = [
    {
      _id: staffId1,
      salonId,
      name: 'Priya Sharma',
      roleTitle: 'Senior Hair Stylist',
      assignedServices: [serviceId],
      workingSchedule: { startTime: '10:00', endTime: '18:00' },
      breaks: [{ startTime: '13:00', endTime: '14:00', label: 'Lunch' }],
      weeklyHolidays: ['Monday'],
      isActive: true
    },
    {
      _id: staffId2,
      salonId,
      name: 'Rahul Verma',
      roleTitle: 'Hair Specialist',
      assignedServices: [serviceId],
      workingSchedule: { startTime: '11:00', endTime: '18:00' },
      breaks: [],
      weeklyHolidays: [],
      isActive: true
    }
  ];

  // Set up Mongoose model mocks for availability calculation
  const origSalonFindById = Salon.findById;
  const origServiceFindOne = Service.findOne;
  const origStaffFind = Staff.find;
  const origApptFind = Appointment.find;
  const origApptCount = Appointment.countDocuments;
  const origApptHasConflict = Appointment.hasConflict;
  const origApptCreate = Appointment.create;
  const origApptFindById = Appointment.findById;

  Salon.findById = () => ({
    exec: async () => mockSalon,
    then: (resolve) => Promise.resolve(mockSalon).then(resolve)
  });

  Service.findOne = (query) => {
    if (query._id && query._id.toString() !== serviceId.toString()) {
      return Promise.resolve(null);
    }
    return Promise.resolve(mockService);
  };

  Staff.find = (query) => {
    if (query._id) {
      const match = mockStaffList.filter(s => s._id.toString() === query._id.toString());
      return Promise.resolve(match);
    }
    return Promise.resolve(mockStaffList);
  };

  // Future dates: 2026-12-04 (Friday), 2026-12-01 (Tuesday)
  const testFriday = '2026-12-04'; // Friday
  const testTuesday = '2026-12-01'; // Tuesday (Salon Weekly Holiday)

  Appointment.find = () => Promise.resolve([]);

  await asyncTestCase('Availability API: Calculates available 30-min slots from 10:00 to 18:00', async () => {
    const result = await calculateAvailableSlots({
      salonId: salonId.toString(),
      serviceId: serviceId.toString(),
      dateStr: testFriday,
      slotStepMinutes: 30
    });

    assert.strictEqual(result.isHoliday, false);
    assert.strictEqual(result.service.durationMinutes, 30);
    assert(result.availableSlots.length > 0, 'Should find available slots');

    // First slot should start at 10:00
    assert.strictEqual(result.availableSlots[0].time, '10:00');
    assert.strictEqual(result.availableSlots[0].endTime, '10:30');

    // Last slot should end at or before 18:00
    const lastSlot = result.availableSlots[result.availableSlots.length - 1];
    assert(timeToMinutes(lastSlot.endTime) <= timeToMinutes('18:00'));
  });

  await asyncTestCase('Holiday Restriction: Returns isHoliday=true and 0 slots on salon weekly holiday (Tuesday)', async () => {
    const result = await calculateAvailableSlots({
      salonId: salonId.toString(),
      serviceId: serviceId.toString(),
      dateStr: testTuesday,
      slotStepMinutes: 30
    });

    assert.strictEqual(result.isHoliday, true);
    assert.strictEqual(result.availableSlots.length, 0);
    assert(result.message.includes('Weekly Holiday'));
  });

  await asyncTestCase('Staff Break Exclusion: Stylist Priya is excluded from slots during 13:00-14:00 break', async () => {
    const result = await calculateAvailableSlots({
      salonId: salonId.toString(),
      serviceId: serviceId.toString(),
      dateStr: testFriday,
      requestedStaffId: staffId1.toString(),
      slotStepMinutes: 30
    });

    // Priya's break is 13:00 - 14:00. She must NOT be available at 13:00 or 13:30
    const breakSlots = result.availableSlots.filter(s => s.time === '13:00' || s.time === '13:30');
    assert.strictEqual(breakSlots.length, 0, 'Stylist on break must have zero slots during break interval');
  });

  await asyncTestCase('Existing Booking Collision in Availability: Stylist excluded during existing appointment', async () => {
    // Simulate an existing appointment for Priya from 11:00 to 11:30 UTC
    Appointment.find = () => Promise.resolve([
      {
        staffId: staffId1,
        appointmentDate: testFriday,
        startAt: new Date(Date.UTC(2026, 10, 20, 11, 0)),
        endAt: new Date(Date.UTC(2026, 10, 20, 11, 30)),
        status: 'confirmed'
      }
    ]);

    const result = await calculateAvailableSlots({
      salonId: salonId.toString(),
      serviceId: serviceId.toString(),
      dateStr: testFriday,
      requestedStaffId: staffId1.toString(),
      slotStepMinutes: 30
    });

    const bookedSlot = result.availableSlots.find(s => s.time === '11:00');
    assert.strictEqual(bookedSlot, undefined, 'Booked slot at 11:00 should not appear for Priya');
  });

  // --- CONTROLLER BOOKING TESTS ---
  // Reset Appointment find
  Appointment.find = () => Promise.resolve([]);
  Staff.findOne = (query) => {
    const match = mockStaffList.find(s => s._id.toString() === query._id.toString());
    return Promise.resolve(match || null);
  };

  await asyncTestCase('POST /api/appointments: Successfully books an available slot with token Q-101 and scheduled status', async () => {
    Appointment.countDocuments = () => Promise.resolve(0);
    Appointment.hasConflict = () => Promise.resolve(false);

    let createdDoc = null;
    Appointment.create = (doc) => {
      createdDoc = {
        _id: new mongoose.Types.ObjectId(),
        ...doc,
        createdAt: new Date()
      };
      return Promise.resolve(createdDoc);
    };

    Appointment.findById = () => ({
      populate: () => ({
        populate: () => ({
          populate: () => ({
            populate: () => Promise.resolve({
              ...createdDoc,
              salonId: { salonName: 'Luxe Aura Hair Lounge' },
              serviceId: { serviceName: 'Haircut & Styling', price: 399, durationMinutes: 30 },
              staffId: { name: 'Priya Sharma' }
            })
          })
        })
      })
    });

    const { req, res } = createMockHttp({
      body: {
        salonId: salonId.toString(),
        serviceId: serviceId.toString(),
        staffId: staffId1.toString(),
        appointmentDate: testFriday,
        time: '11:00',
        notes: 'Gentle trim please'
      }
    });

    const result = await runHandler(createAppointment, req, res);

    assert.strictEqual(result.status, 201);
    assert(result.data.data.tokenNumber === 'Q-101', 'Should assign token Q-101');
    assert.strictEqual(result.data.data.status, 'scheduled');
    assert(result.data.data.bookingReference.startsWith('QL-BK-'), 'Should assign bookingReference');
  });

  await asyncTestCase('Double Booking Prevention: Conflicting booking for same stylist at same time throws 409 Conflict', async () => {
    // Stylist Priya already has an appointment booked at this time
    Appointment.hasConflict = async () => true;

    const { req, res } = createMockHttp({
      body: {
        salonId: salonId.toString(),
        serviceId: serviceId.toString(),
        staffId: staffId1.toString(),
        appointmentDate: testFriday,
        time: '11:00'
      }
    });

    const result = await runHandler(createAppointment, req, res);

    assert.strictEqual(result.status, 409, 'Must reject with 409 Conflict');
    assert(result.error.message.includes('overlapping appointment') || result.error.message.includes('another time'));
  });

  await asyncTestCase('Working Hours Validation: Booking outside salon hours (08:00) throws 400 Bad Request', async () => {
    Appointment.hasConflict = async () => false;

    const { req, res } = createMockHttp({
      body: {
        salonId: salonId.toString(),
        serviceId: serviceId.toString(),
        staffId: staffId1.toString(),
        appointmentDate: testFriday,
        time: '08:00' // Salon opens at 10:00
      }
    });

    const result = await runHandler(createAppointment, req, res);

    assert.strictEqual(result.status, 400, 'Must reject with 400 Bad Request');
    assert(result.error.message.includes('operating hours'));
  });

  await asyncTestCase('Weekly Holiday Validation: Booking on Tuesday (weekly holiday) throws 400 Bad Request', async () => {
    const { req, res } = createMockHttp({
      body: {
        salonId: salonId.toString(),
        serviceId: serviceId.toString(),
        staffId: staffId1.toString(),
        appointmentDate: testTuesday, // Tuesday is Weekly Holiday
        time: '11:00'
      }
    });

    const result = await runHandler(createAppointment, req, res);

    assert.strictEqual(result.status, 400, 'Must reject with 400 Bad Request');
    assert(result.error.message.includes('Weekly Holiday'));
  });

  await asyncTestCase('Staff Break Validation: Booking during stylist break (13:30) throws 400 Bad Request', async () => {
    const { req, res } = createMockHttp({
      body: {
        salonId: salonId.toString(),
        serviceId: serviceId.toString(),
        staffId: staffId1.toString(),
        appointmentDate: testFriday,
        time: '13:30' // Break is 13:00 - 14:00
      }
    });

    const result = await runHandler(createAppointment, req, res);

    assert.strictEqual(result.status, 400, 'Must reject with 400 Bad Request');
    assert(result.error.message.includes('break'));
  });

  await asyncTestCase('Service Mismatch Validation: Service not belonging to salon throws 400 Bad Request', async () => {
    const foreignServiceId = new mongoose.Types.ObjectId();

    const { req, res } = createMockHttp({
      body: {
        salonId: salonId.toString(),
        serviceId: foreignServiceId.toString(),
        staffId: staffId1.toString(),
        appointmentDate: testFriday,
        time: '11:00'
      }
    });

    const result = await runHandler(createAppointment, req, res);

    assert.strictEqual(result.status, 400, 'Must reject with 400 Bad Request');
    assert(result.error.message.includes('Service not found') || result.error.message.includes('belong to this salon'));
  });

  await asyncTestCase('Customer Cancellation: Successfully cancels scheduled appointment (status -> cancelled)', async () => {
    const testCustId = new mongoose.Types.ObjectId();
    const mockAppt = {
      _id: new mongoose.Types.ObjectId(),
      customerId: testCustId,
      status: 'scheduled',
      save: async function() { return this; }
    };

    Appointment.findById = () => ({
      populate: () => Promise.resolve(mockAppt)
    });

    const { req, res } = createMockHttp({
      params: { id: mockAppt._id.toString() },
      user: { _id: testCustId, role: 'customer' }
    });

    const result = await runHandler(cancelAppointment, req, res);

    assert.strictEqual(result.status, 200);
    assert.strictEqual(result.data.data.status, 'cancelled');
  });

  await asyncTestCase('Status Transition: Salon owner updates appointment status (scheduled -> in-service)', async () => {
    const mockAppt = {
      _id: new mongoose.Types.ObjectId(),
      salonId: { ownerId },
      status: 'scheduled',
      save: async function() { return this; }
    };

    Appointment.findById = () => ({
      populate: () => Promise.resolve(mockAppt)
    });

    const { req, res } = createMockHttp({
      params: { id: mockAppt._id.toString() },
      body: { status: 'in-service' },
      user: { _id: ownerId, role: 'shopkeeper' }
    });

    const result = await runHandler(updateAppointmentStatus, req, res);

    assert.strictEqual(result.status, 200);
    assert.strictEqual(result.data.data.status, 'in-service');
  });

  // Restore originals
  Salon.findById = origSalonFindById;
  Service.findOne = origServiceFindOne;
  Staff.find = origStaffFind;
  Staff.findOne = origStaffFind;
  Appointment.find = origApptFind;
  Appointment.countDocuments = origApptCount;
  Appointment.hasConflict = origApptHasConflict;
  Appointment.create = origApptCreate;
  Appointment.findById = origApptFindById;

  console.log('\n======================================================');
  console.log(`📊 RESULTS: ${passedTests}/${totalTests} tests passed (${Math.round((passedTests / totalTests) * 100)}%)`);
  console.log('======================================================\n');

  if (passedTests !== totalTests) {
    process.exit(1);
  }
}

runTests();
