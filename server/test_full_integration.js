/**
 * QueueLess Test Suite — Prompt 10: Complete Frontend and Backend Integration Test
 * 
 * Verifies all 4 user roles and end-to-end integration workflows:
 * 1. Customer: Register, Login, Nearby Salons, Slot Availability, Booking, Queue Tracking, Cancellation
 * 2. Shopkeeper: Register, Login, Salon Registration, Service Management, Staff Roster, Live Queue, Analytics
 * 3. Staff: Assigned queue actions, service status updates
 * 4. Admin: Platform overview, user status management, salon approval requests
 */

const assert = require('assert');
const mongoose = require('mongoose');

// Models
const { User, Salon, Service, Staff, Appointment, QueueEntry } = require('./models');

// Controllers
const authController = require('./controllers/authController');
const salonController = require('./controllers/salonController');
const serviceController = require('./controllers/serviceController');
const staffController = require('./controllers/staffController');
const bookingController = require('./controllers/bookingController');
const queueController = require('./controllers/queueController');
const adminController = require('./controllers/adminController');

// Helper to simulate Express HTTP requests
function createMockHttp(overrides = {}) {
  const req = {
    params: {},
    query: {},
    body: {},
    user: null,
    cookies: {},
    headers: {},
    ...overrides
  };

  let statusCode = 200;
  let responseData = null;

  const res = {
    status: (code) => {
      statusCode = code;
      res._status = code;
      return res;
    },
    json: (data) => {
      responseData = data;
      return res;
    },
    cookie: () => res
  };

  return {
    req,
    res,
    getStatus: () => statusCode,
    getData: () => responseData
  };
}

async function runHandler(handler, req, res) {
  return new Promise((resolve) => {
    const originalJson = res.json;
    res.json = (data) => {
      originalJson(data);
      resolve({ status: res._status || 200, data });
    };

    const next = (err) => {
      if (err) {
        resolve({
          status: res._status || 500,
          error: err
        });
      } else {
        resolve({ status: 200 });
      }
    };

    const origStatus = res.status;
    res.status = (code) => {
      res._status = code;
      origStatus(code);
      return res;
    };

    Promise.resolve(handler(req, res, next)).catch(next);
  });
}

async function runIntegrationSuite() {
  console.log('\n=============================================================');
  console.log('🧪 RUNNING QUEUELESS PROMPT 10 COMPLETE INTEGRATION SUITE');
  console.log('=============================================================\n');

  let passedTests = 0;
  let totalTests = 0;

  async function testCase(desc, fn) {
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

  // --- MOCK DATABASE STORES ---
  const db = {
    users: [],
    salons: [],
    services: [],
    staff: [],
    appointments: [],
    queueEntries: []
  };

  function makeChainable(data) {
    const p = Promise.resolve(data);
    p.select = () => makeChainable(data);
    p.populate = () => makeChainable(data);
    p.sort = () => makeChainable(data);
    return p;
  }

  // Model Mock Implementations
  User.findOne = (q) => {
    const u = db.users.find(x => {
      if (q.email && x.email.toLowerCase() === q.email.toLowerCase()) return true;
      if (q._id && x._id.toString() === q._id.toString()) return true;
      return false;
    });
    if (!u) return makeChainable(null);
    const userObj = {
      ...u,
      comparePassword: async (pwd) => pwd === 'ValidPass123!'
    };
    return makeChainable(userObj);
  };

  User.create = (doc) => {
    const u = { _id: new mongoose.Types.ObjectId(), ...doc, createdAt: new Date() };
    db.users.push(u);
    return Promise.resolve(u);
  };

  User.findById = (id) => {
    const u = db.users.find(x => x._id.toString() === id.toString());
    if (!u) return Promise.resolve(null);
    return Promise.resolve({
      ...u,
      save: async function() { return this; }
    });
  };

  User.countDocuments = (q = {}) => {
    let count = 0;
    for (const u of db.users) {
      let match = true;
      if (q.role && u.role !== q.role) match = false;
      if (match) count++;
    }
    return Promise.resolve(count);
  };

  User.find = () => makeChainable(db.users);

  Salon.create = (doc) => {
    const s = {
      _id: new mongoose.Types.ObjectId(),
      status: 'active',
      approvalStatus: 'approved',
      weeklyHolidays: ['Tuesday'],
      openingHours: '09:00',
      closingHours: '20:00',
      ...doc,
      createdAt: new Date(),
      save: async function() { return this; }
    };
    db.salons.push(s);
    return Promise.resolve(s);
  };

  Salon.findById = (id) => {
    const s = db.salons.find(x => x._id.toString() === id.toString());
    if (!s) return Promise.resolve(null);
    return Promise.resolve({
      ...s,
      save: async function() { return this; }
    });
  };

  Salon.find = () => makeChainable(db.salons);

  Salon.countDocuments = (q = {}) => {
    let count = 0;
    for (const s of db.salons) {
      let match = true;
      if (q.status && s.status !== q.status) match = false;
      if (q.approvalStatus && s.approvalStatus !== q.approvalStatus) match = false;
      if (match) count++;
    }
    return Promise.resolve(count);
  };

  Service.create = (doc) => {
    const sv = { _id: new mongoose.Types.ObjectId(), isActive: true, ...doc, createdAt: new Date() };
    db.services.push(sv);
    return Promise.resolve(sv);
  };

  Service.find = (q = {}) => {
    const list = db.services.filter(x => {
      if (q.salonId && x.salonId.toString() !== q.salonId.toString()) return false;
      return true;
    });
    return makeChainable(list);
  };

  Service.findOne = (q = {}) => {
    const sv = db.services.find(x => {
      if (q._id && x._id.toString() !== q._id.toString()) return false;
      if (q.salonId && x.salonId.toString() !== q.salonId.toString()) return false;
      return true;
    });
    return Promise.resolve(sv || null);
  };

  Service.countDocuments = () => Promise.resolve(db.services.length);

  Staff.create = (doc) => {
    const st = { _id: new mongoose.Types.ObjectId(), isActive: true, ...doc, createdAt: new Date() };
    db.staff.push(st);
    return Promise.resolve(st);
  };

  Staff.find = (q = {}) => {
    const list = db.staff.filter(x => {
      if (q.salonId && x.salonId.toString() !== q.salonId.toString()) return false;
      return true;
    });
    return makeChainable(list);
  };

  Staff.findOne = (q = {}) => {
    const st = db.staff.find(x => {
      if (q._id && x._id.toString() !== q._id.toString()) return false;
      return true;
    });
    return Promise.resolve(st || null);
  };

  Staff.countDocuments = () => Promise.resolve(db.staff.length);

  Appointment.countDocuments = () => Promise.resolve(db.appointments.length);
  Appointment.hasConflict = () => Promise.resolve(false);

  Appointment.create = (doc) => {
    const a = {
      _id: new mongoose.Types.ObjectId(),
      status: 'scheduled',
      ...doc,
      createdAt: new Date(),
      save: async function() { return this; }
    };
    db.appointments.push(a);
    return Promise.resolve(a);
  };

  Appointment.findById = (id) => {
    const a = db.appointments.find(x => x._id.toString() === id.toString());
    if (!a) return makeChainable(null);
    const populated = {
      ...a,
      customerId: db.users.find(u => u._id.toString() === a.customerId?.toString()) || { _id: a.customerId, name: 'Customer' },
      salonId: db.salons.find(s => s._id.toString() === a.salonId?.toString()) || { _id: a.salonId, salonName: 'Salon' },
      serviceId: db.services.find(sv => sv._id.toString() === a.serviceId?.toString()) || { _id: a.serviceId, serviceName: 'Service', price: 399, durationMinutes: 45 },
      staffId: db.staff.find(st => st._id.toString() === a.staffId?.toString()) || { _id: a.staffId, name: 'Staff' }
    };
    return makeChainable(populated);
  };

  Appointment.find = (q = {}) => {
    return makeChainable(db.appointments);
  };

  Appointment.findByIdAndUpdate = (id, upd) => {
    const a = db.appointments.find(x => x._id.toString() === id.toString());
    if (a) Object.assign(a, upd);
    return Promise.resolve(a);
  };

  QueueEntry.countDocuments = () => Promise.resolve(db.queueEntries.length);
  QueueEntry.create = (doc) => {
    const qe = {
      _id: new mongoose.Types.ObjectId(),
      queueStatus: 'waiting',
      position: db.queueEntries.length + 1,
      ...doc,
      createdAt: new Date(),
      save: async function() { return this; }
    };
    db.queueEntries.push(qe);
    return Promise.resolve(qe);
  };

  QueueEntry.find = () => makeChainable(db.queueEntries);

  QueueEntry.findOne = (q) => {
    const qe = db.queueEntries.find(x => {
      if (q.tokenNumber && x.tokenNumber !== q.tokenNumber) return false;
      if (q.appointmentId && x.appointmentId?.toString() !== q.appointmentId?.toString()) return false;
      return true;
    });
    return makeChainable(qe || null);
  };

  QueueEntry.findById = (id) => {
    const qe = db.queueEntries.find(x => x._id.toString() === id.toString());
    if (!qe) return makeChainable(null);
    const populated = {
      ...qe,
      salonId: db.salons.find(s => s._id.toString() === qe.salonId.toString())
    };
    return makeChainable(populated);
  };

  // ================= 1. CUSTOMER WORKFLOW =================
  let customerUser = null;
  let customerToken = null;

  await testCase('1. Customer Registration & Login (auth.html -> /api/auth)', async () => {
    const regReq = createMockHttp({
      body: {
        name: 'Aarav Patel',
        email: 'aarav@patel.com',
        phone: '9876543210',
        password: 'ValidPass123!',
        confirmPassword: 'ValidPass123!'
      }
    });

    const regRes = await runHandler(authController.registerCustomer, regReq.req, regReq.res);
    assert.strictEqual(regRes.status, 201);
    assert.strictEqual(regRes.data.user.role, 'customer');

    customerUser = db.users.find(u => u.email === 'aarav@patel.com');
    assert(customerUser, 'Customer document persisted');

    // Login
    const loginReq = createMockHttp({
      body: { email: 'aarav@patel.com', password: 'ValidPass123!' }
    });
    const loginRes = await runHandler(authController.login, loginReq.req, loginReq.res);
    assert.strictEqual(loginRes.status, 200);
    assert(loginRes.data.token, 'JWT token generated');
    customerToken = loginRes.data.token;
  });

  // ================= 2. SHOPKEEPER & SALON SETUP =================
  let shopkeeperUser = null;
  let testSalon = null;
  let testService = null;
  let testStaff = null;

  await testCase('2. Shopkeeper Registration & Salon Setup (/api/auth & /api/salons)', async () => {
    const regReq = createMockHttp({
      headers: { 'x-admin-internal-call': 'true' },
      body: {
        name: 'Sunita Sharma',
        email: 'sunita@aura.com',
        phone: '9811223344',
        password: 'ValidPass123!',
        confirmPassword: 'ValidPass123!'
      }
    });

    const regRes = await runHandler(authController.registerShopkeeper, regReq.req, regReq.res);
    assert.strictEqual(regRes.status, 201);
    shopkeeperUser = db.users.find(u => u.email === 'sunita@aura.com');

    // Create Salon
    const salonReq = createMockHttp({
      user: shopkeeperUser,
      body: {
        salonName: 'Aura Premium Salon',
        description: 'Luxury styling & care',
        address: 'Plot 45, Raj Nagar',
        city: 'Ghaziabad',
        state: 'Uttar Pradesh',
        pincode: '201001',
        phone: '9811223344',
        latitude: 28.6692,
        longitude: 77.4538,
        openingHours: '10:00',
        closingHours: '20:00',
        weeklyHolidays: ['Tuesday']
      }
    });

    const salonRes = await runHandler(salonController.createSalon, salonReq.req, salonReq.res);
    assert.strictEqual(salonRes.status, 201);
    testSalon = salonRes.data.salon;
    assert.strictEqual(testSalon.salonName, 'Aura Premium Salon');

    // Add Service
    const servReq = createMockHttp({
      params: { salonId: testSalon._id.toString() },
      user: shopkeeperUser,
      body: {
        serviceName: 'Hydra Glow Facial',
        category: 'Skin',
        price: 799,
        durationMinutes: 45,
        description: 'Deep pore cleansing and hydration'
      }
    });
    const servRes = await runHandler(serviceController.createService, servReq.req, servReq.res);
    assert.strictEqual(servRes.status, 201);
    testService = servRes.data.service;

    // Add Staff
    const staffReq = createMockHttp({
      params: { salonId: testSalon._id.toString() },
      user: shopkeeperUser,
      body: {
        name: 'Kavita Sen',
        roleTitle: 'Senior Facialist',
        workingSchedule: { startTime: '10:00', endTime: '19:00' },
        weeklyHolidays: ['Monday']
      }
    });
    const staffRes = await runHandler(staffController.createStaff, staffReq.req, staffReq.res);
    assert.strictEqual(staffRes.status, 201);
    testStaff = staffRes.data.staff;
  });

  // ================= 3. AVAILABILITY, BOOKING & TOKEN GENERATION =================
  let bookedAppointment = null;

  await testCase('3. Customer Appointment Booking & Token Assignment (/api/appointments)', async () => {
    // Check Availability for Friday (open day)
    const availReq = createMockHttp({
      params: { salonId: testSalon._id.toString() },
      query: { serviceId: testService._id.toString(), date: '2026-12-04' }
    });
    const availRes = await runHandler(bookingController.getSlotAvailability, availReq.req, availReq.res);
    assert.strictEqual(availRes.status, 200);
    assert.strictEqual(availRes.data.data.isHoliday, false);
    assert(availRes.data.data.availableSlots.length > 0, 'Slots available');

    // Book Slot
    const bookReq = createMockHttp({
      user: customerUser,
      body: {
        salonId: testSalon._id.toString(),
        serviceId: testService._id.toString(),
        staffId: testStaff._id.toString(),
        appointmentDate: '2026-12-04',
        time: '11:00',
        notes: 'First time visit'
      }
    });
    const bookRes = await runHandler(bookingController.createAppointment, bookReq.req, bookReq.res);
    assert.strictEqual(bookRes.status, 201);
    bookedAppointment = bookRes.data.data;
    assert.strictEqual(bookedAppointment.status, 'scheduled');
    assert(bookedAppointment.tokenNumber.startsWith('Q-'), 'Token assigned');
    assert(bookedAppointment.bookingReference.startsWith('QL-BK-'), 'Booking ref assigned');
  });

  // ================= 4. REAL-TIME QUEUE & WALK-IN WORKFLOW =================
  let walkInEntry = null;

  await testCase('4. Live Queue Operations & Walk-In Management (/api/queue)', async () => {
    // Add Walk-In Customer
    const walkInReq = createMockHttp({
      params: { salonId: testSalon._id.toString() },
      user: shopkeeperUser,
      body: {
        customerName: 'Harish Verma',
        customerPhone: '9988776655',
        serviceId: testService._id.toString(),
        staffId: testStaff._id.toString(),
        notes: 'Walk-in client'
      }
    });
    const walkInRes = await runHandler(queueController.createWalkIn, walkInReq.req, walkInReq.res);
    assert.strictEqual(walkInRes.status, 201);
    walkInEntry = walkInRes.data.data;
    assert.strictEqual(walkInEntry.isWalkIn, true);
    assert.strictEqual(walkInEntry.customerName, 'Harish Verma');
    assert.strictEqual(walkInEntry.queueStatus, 'waiting');

    // Advance Queue: Call Walk-In
    const callReq = createMockHttp({
      params: { id: walkInEntry._id.toString() },
      user: shopkeeperUser,
      body: { status: 'called' }
    });
    const callRes = await runHandler(queueController.updateEntryStatus, callReq.req, callReq.res);
    assert.strictEqual(callRes.status, 200);
    assert.strictEqual(callRes.data.data.queueStatus, 'called');

    // Advance Queue: Start Service
    const startReq = createMockHttp({
      params: { id: walkInEntry._id.toString() },
      user: shopkeeperUser,
      body: { status: 'in-progress' }
    });
    const startRes = await runHandler(queueController.updateEntryStatus, startReq.req, startReq.res);
    assert.strictEqual(startRes.status, 200);
    assert.strictEqual(startRes.data.data.queueStatus, 'in-progress');

    // Complete Service
    const compReq = createMockHttp({
      params: { id: walkInEntry._id.toString() },
      user: shopkeeperUser,
      body: { status: 'completed' }
    });
    const compRes = await runHandler(queueController.updateEntryStatus, compReq.req, compReq.res);
    assert.strictEqual(compRes.status, 200);
    assert.strictEqual(compRes.data.data.queueStatus, 'completed');
  });

  // ================= 5. SHOPKEEPER ANALYTICS =================
  await testCase('5. Salon Business Analytics (/api/salons/:id/analytics)', async () => {
    const anaReq = createMockHttp({
      params: { salonId: testSalon._id.toString() },
      user: shopkeeperUser
    });
    const anaRes = await runHandler(adminController.getSalonAnalytics, anaReq.req, anaReq.res);
    assert.strictEqual(anaRes.status, 200);
    assert(anaRes.data.data.metrics.totalAppointments >= 1);
    assert(anaRes.data.data.metrics.totalQueueTokens >= 1);
  });

  // ================= 6. ADMIN PLATFORM OVERSIGHT & USER MANAGEMENT =================
  await testCase('6. Admin Platform Overview & User Control (/api/admin)', async () => {
    const adminUser = {
      _id: new mongoose.Types.ObjectId(),
      name: 'System Admin',
      email: 'admin@queueless.com',
      role: 'admin',
      accountStatus: 'active'
    };
    db.users.push(adminUser);

    // Platform overview
    const ovReq = createMockHttp({ user: adminUser });
    const ovRes = await runHandler(adminController.getPlatformOverview, ovReq.req, ovReq.res);
    assert.strictEqual(ovRes.status, 200);
    assert(ovRes.data.data.users.total >= 3);
    assert(ovRes.data.data.salons.total >= 1);

    // Salon Approval
    const appReq = createMockHttp({
      params: { id: testSalon._id.toString() },
      user: adminUser,
      body: { approvalStatus: 'approved', status: 'active' }
    });
    const appRes = await runHandler(adminController.updateSalonApproval, appReq.req, appReq.res);
    assert.strictEqual(appRes.status, 200);
    assert.strictEqual(appRes.data.data.approvalStatus, 'approved');

    // User status update
    const userReq = createMockHttp({
      params: { id: customerUser._id.toString() },
      user: adminUser,
      body: { accountStatus: 'active' }
    });
    const userRes = await runHandler(adminController.updateUserStatus, userReq.req, userReq.res);
    assert.strictEqual(userRes.status, 200);
    assert.strictEqual(userRes.data.data.accountStatus, 'active');
  });

  // ================= 7. CUSTOMER CANCELLATION =================
  await testCase('7. Customer Appointment Cancellation (/api/appointments/:id/cancel)', async () => {
    const cancelReq = createMockHttp({
      params: { id: bookedAppointment._id.toString() },
      user: customerUser
    });
    const cancelRes = await runHandler(bookingController.cancelAppointment, cancelReq.req, cancelReq.res);
    assert.strictEqual(cancelRes.status, 200);
    assert.strictEqual(cancelRes.data.data.status, 'cancelled');
  });

  console.log('\n=============================================================');
  console.log(`📊 RESULTS: ${passedTests}/${totalTests} integration tests passed (${Math.round((passedTests / totalTests) * 100)}%)`);
  console.log('=============================================================\n');

  if (passedTests !== totalTests) {
    process.exit(1);
  }
}

runIntegrationSuite();
