/**
 * QueueLess Test Suite — Prompt 09: Real-Time Queue Management System
 * 
 * Tests:
 * 1. Token generation: unique sequential tokens per salon per operating day (Q-101, Q-102...)
 * 2. Appointment check-in into live queue
 * 3. Walk-in customer addition with staff and service assignment
 * 4. Queue positions recalculation (1, 2, 3...)
 * 5. Estimated wait time calculation
 * 6. Status transition: waiting -> called (sets calledAt)
 * 7. Status transition: called -> in-progress (sets startedAt, position 0)
 * 8. Status transition: in-progress -> completed (sets completedAt, advances queue)
 * 9. Status transition: waiting -> no-show
 * 10. Status transition: waiting -> cancelled
 * 11. Live salon queue state generation (current token, next customer, counts)
 * 12. Socket.IO real-time event broadcasting and customer update isolation
 * 13. Multiple simultaneous customers and walk-ins consistency
 */

const assert = require('assert');
const mongoose = require('mongoose');

const {
  getTodayDateString,
  generateTokenNumber,
  addToQueue,
  recalculateQueuePositions,
  updateQueueStatus,
  getSalonQueueState,
  addWalkInCustomer,
  checkInAppointment,
  dailyTokenCounters
} = require('./services/queueService');

const {
  getLiveSalonQueue,
  createWalkIn,
  updateEntryStatus,
  checkIn,
  getCustomerQueueStatus,
  getMyActiveQueue
} = require('./controllers/queueController');

const { QueueEntry, Salon, Service, Staff, Appointment, User } = require('./models');
const socketConfig = require('./config/socket');

// Mock HTTP helper
function createMockHttp(reqOverrides = {}) {
  const req = {
    params: {},
    query: {},
    body: {},
    user: {
      _id: new mongoose.Types.ObjectId(),
      name: 'Owner User',
      email: 'owner@salon.com',
      role: 'shopkeeper'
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

async function runTests() {
  console.log('\n======================================================');
  console.log('🧪 RUNNING QUEUELESS PROMPT 09 REAL-TIME QUEUE SUITE');
  console.log('======================================================\n');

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

  const salonId = new mongoose.Types.ObjectId();
  const ownerId = new mongoose.Types.ObjectId();
  const serviceId = new mongoose.Types.ObjectId();
  const staffId = new mongoose.Types.ObjectId();
  const customerId = new mongoose.Types.ObjectId();
  const todayStr = getTodayDateString();

  const mockSalon = {
    _id: salonId,
    ownerId,
    salonName: 'Luxe Aura Hair Lounge',
    status: 'active'
  };

  const mockService = {
    _id: serviceId,
    salonId,
    serviceName: 'Beard Styling',
    durationMinutes: 20
  };

  const mockStaff = {
    _id: staffId,
    salonId,
    name: 'Rahul Verma',
    isActive: true
  };

  // Mock Socket.IO emissions
  const emittedSalonUpdates = [];
  const emittedCustomerUpdates = [];
  const emittedStatusChanges = [];

  socketConfig.emitSalonQueueUpdated = (sId, state) => {
    emittedSalonUpdates.push({ salonId: sId, state });
  };
  socketConfig.emitCustomerQueueUpdate = (cId, token, data) => {
    emittedCustomerUpdates.push({ customerId: cId, tokenNumber: token, data });
  };
  socketConfig.emitQueueStatusChanged = (sId, payload) => {
    emittedStatusChanges.push({ salonId: sId, payload });
  };

  // In-memory queue repository for tests
  let queueMemory = [];

  // Mongoose mocks
  Salon.findById = (id) => Promise.resolve(id.toString() === salonId.toString() ? mockSalon : null);
  Service.findOne = () => Promise.resolve(mockService);
  Staff.findOne = () => Promise.resolve(mockStaff);

  QueueEntry.countDocuments = (query) => {
    let count = 0;
    for (const item of queueMemory) {
      let match = true;
      if (query.salonId && item.salonId.toString() !== query.salonId.toString()) match = false;
      if (query.queueDate && item.queueDate !== query.queueDate) match = false;
      if (query.queueStatus && item.queueStatus !== query.queueStatus) match = false;
      if (match) count++;
    }
    return Promise.resolve(count);
  };

  QueueEntry.findOne = (query) => {
    const item = queueMemory.find(q => {
      if (query.salonId && q.salonId.toString() !== query.salonId.toString()) return false;
      if (query.queueDate && q.queueDate !== query.queueDate) return false;
      if (query.tokenNumber && q.tokenNumber !== query.tokenNumber) return false;
      if (query.appointmentId && q.appointmentId?.toString() !== query.appointmentId?.toString()) return false;
      return true;
    });
    return Promise.resolve(item || null);
  };

  QueueEntry.find = (query) => {
    let res = queueMemory.filter(q => {
      if (query.salonId && q.salonId.toString() !== query.salonId.toString()) return false;
      if (query.queueDate && q.queueDate !== query.queueDate) return false;
      if (query.queueStatus) {
        if (typeof query.queueStatus === 'string' && q.queueStatus !== query.queueStatus) return false;
        if (query.queueStatus.$in && !query.queueStatus.$in.includes(q.queueStatus)) return false;
      }
      return true;
    });

    return {
      sort: (sortObj) => {
        if (sortObj.createdAt) {
          res.sort((a, b) => a.createdAt - b.createdAt);
        }
        return Promise.resolve(res);
      },
      then: (resolve) => Promise.resolve(res).then(resolve)
    };
  };

  QueueEntry.create = (doc) => {
    const item = {
      _id: new mongoose.Types.ObjectId(),
      ...doc,
      createdAt: new Date(),
      save: async function() { return this; }
    };
    queueMemory.push(item);
    return Promise.resolve(item);
  };

  QueueEntry.findById = (id) => {
    const item = queueMemory.find(q => q._id.toString() === id.toString());
    if (!item) return Promise.resolve(null);
    return {
      populate: () => Promise.resolve({ ...item, salonId: mockSalon }),
      then: (resolve) => Promise.resolve(item).then(resolve)
    };
  };

  Appointment.findByIdAndUpdate = () => Promise.resolve({});

  // --- TEST 1: Sequential Token Generation ---
  await testCase('1. Token generation: generates unique sequential tokens (Q-101, Q-102, Q-103)', async () => {
    queueMemory = [];
    dailyTokenCounters.clear();
    const t1 = await generateTokenNumber(salonId, todayStr);
    assert.strictEqual(t1, 'Q-101');

    queueMemory.push({ salonId, queueDate: todayStr, tokenNumber: 'Q-101' });
    const t2 = await generateTokenNumber(salonId, todayStr);
    assert.strictEqual(t2, 'Q-102');

    queueMemory.push({ salonId, queueDate: todayStr, tokenNumber: 'Q-102' });
    const t3 = await generateTokenNumber(salonId, todayStr);
    assert.strictEqual(t3, 'Q-103');
  });

  // --- TEST 2: Appointment Check-in into Queue ---
  await testCase('2. Appointment check-in: appointment enters queue with status waiting and token Q-101', async () => {
    queueMemory = [];
    dailyTokenCounters.clear();
    const apptId = new mongoose.Types.ObjectId();

    Appointment.findById = () => ({
      populate: () => ({
        populate: () => ({
          populate: () => ({
            populate: () => Promise.resolve({
              _id: apptId,
              salonId: mockSalon,
              serviceId: mockService,
              staffId: mockStaff,
              customerId: { _id: customerId, name: 'Ananya Sharma', phone: '9876543210' },
              status: 'scheduled'
            })
          })
        })
      })
    });

    const entry = await checkInAppointment(apptId.toString(), { _id: customerId });

    assert.strictEqual(entry.tokenNumber, 'Q-101');
    assert.strictEqual(entry.queueStatus, 'waiting');
    assert.strictEqual(entry.customerName, 'Ananya Sharma');
    assert.strictEqual(entry.position, 1);
  });

  // --- TEST 3: Walk-In Customer Addition ---
  await testCase('3. Walk-in customer management: adds walk-in with custom service, staff and token', async () => {
    const walkin = await addWalkInCustomer({
      salonId,
      customerName: 'Vikram Malhotra',
      customerPhone: '9811122233',
      serviceId,
      staffId,
      notes: 'Quick beard trim'
    });

    assert.strictEqual(walkin.tokenNumber, 'Q-102');
    assert.strictEqual(walkin.isWalkIn, true);
    assert.strictEqual(walkin.customerName, 'Vikram Malhotra');
    assert.strictEqual(walkin.staffName, 'Rahul Verma');
    assert.strictEqual(walkin.queueStatus, 'waiting');
  });

  // --- TEST 4: Queue Position & Wait Time Recalculation ---
  await testCase('4. Position & Wait time calculation: orders waiting customers (pos 1, 2) and estimates wait', async () => {
    // Current queue: Ananya (pos 1, wait 0m), Vikram (pos 2, wait 20m)
    await recalculateQueuePositions(salonId, todayStr);

    const ananya = queueMemory.find(q => q.customerName === 'Ananya Sharma');
    const vikram = queueMemory.find(q => q.customerName === 'Vikram Malhotra');

    assert.strictEqual(ananya.position, 1);
    assert.strictEqual(ananya.estimatedWaitMinutes, 0);

    assert.strictEqual(vikram.position, 2);
    assert(vikram.estimatedWaitMinutes >= 20, 'Wait time should accumulate duration of customers ahead');
  });

  // --- TEST 5: Status Transition: waiting -> called ---
  await testCase('5. Status transition: waiting -> called records calledAt timestamp and broadcasts event', async () => {
    emittedStatusChanges.length = 0;
    const ananya = queueMemory.find(q => q.customerName === 'Ananya Sharma');

    const updated = await updateQueueStatus(ananya._id.toString(), 'called', { _id: ownerId, role: 'shopkeeper' });

    assert.strictEqual(updated.queueStatus, 'called');
    assert(updated.calledAt instanceof Date);
    assert.strictEqual(emittedStatusChanges.length, 1);
    assert.strictEqual(emittedStatusChanges[0].payload.newStatus, 'called');
  });

  // --- TEST 6: Status Transition: called -> in-progress ---
  await testCase('6. Status transition: called -> in-progress sets startedAt and shifts next customer to position 1', async () => {
    const ananya = queueMemory.find(q => q.customerName === 'Ananya Sharma');
    await updateQueueStatus(ananya._id.toString(), 'in-progress', { _id: ownerId, role: 'shopkeeper' });

    assert.strictEqual(ananya.queueStatus, 'in-progress');
    assert.strictEqual(ananya.position, 0); // Position 0 when active in chair

    // Vikram should now be position 1 in the waiting line!
    const vikram = queueMemory.find(q => q.customerName === 'Vikram Malhotra');
    assert.strictEqual(vikram.position, 1);
  });

  // --- TEST 7: Status Transition: in-progress -> completed ---
  await testCase('7. Status transition: in-progress -> completed sets completedAt and frees queue', async () => {
    const ananya = queueMemory.find(q => q.customerName === 'Ananya Sharma');
    await updateQueueStatus(ananya._id.toString(), 'completed', { _id: ownerId, role: 'shopkeeper' });

    assert.strictEqual(ananya.queueStatus, 'completed');
    assert(ananya.completedAt instanceof Date);
  });

  // --- TEST 8: Live Queue State Query ---
  await testCase('8. getSalonQueueState: returns accurate currentToken, nextCustomer, and live counts', async () => {
    const state = await getSalonQueueState(salonId, todayStr);

    assert.strictEqual(state.nextCustomer?.customerName, 'Vikram Malhotra');
    assert.strictEqual(state.counts.waiting, 1);
    assert.strictEqual(state.counts.completed, 1);
    assert.strictEqual(state.counts.inProgress, 0);
  });

  // --- TEST 9: Status Transition: waiting -> no-show ---
  await testCase('9. Status transition: waiting -> no-show marks entry and clears wait time', async () => {
    const vikram = queueMemory.find(q => q.customerName === 'Vikram Malhotra');
    await updateQueueStatus(vikram._id.toString(), 'no-show', { _id: ownerId, role: 'shopkeeper' });

    assert.strictEqual(vikram.queueStatus, 'no-show');
    assert.strictEqual(vikram.position, 0);
    assert.strictEqual(vikram.estimatedWaitMinutes, 0);
  });

  // --- TEST 10: Status Transition: waiting -> cancelled ---
  await testCase('10. Status transition: cancelled removes customer from queue and advances queue', async () => {
    const walkin2 = await addWalkInCustomer({
      salonId,
      customerName: 'Cancel Test Customer',
      serviceId
    });

    assert.strictEqual(walkin2.queueStatus, 'waiting');
    await updateQueueStatus(walkin2._id.toString(), 'cancelled', { _id: ownerId, role: 'shopkeeper' });

    assert.strictEqual(walkin2.queueStatus, 'cancelled');
  });

  // --- TEST 11: Real-Time Socket.IO Customer Updates Isolation ---
  await testCase('11. Socket.IO Customer Isolation: customers only receive their own booking updates', async () => {
    emittedCustomerUpdates.length = 0;

    // Add customer A and customer B
    const custAId = new mongoose.Types.ObjectId();
    const custBId = new mongoose.Types.ObjectId();

    await addToQueue({ salonId, customerId: custAId, customerName: 'Customer A', serviceId });
    await addToQueue({ salonId, customerId: custBId, customerName: 'Customer B', serviceId });

    // Verify emitted customer updates target specific customerId or tokenNumber
    const aEmissions = emittedCustomerUpdates.filter(u => u.customerId?.toString() === custAId.toString());
    const bEmissions = emittedCustomerUpdates.filter(u => u.customerId?.toString() === custBId.toString());

    assert(aEmissions.length > 0, 'Customer A should receive personal emissions');
    assert(bEmissions.length > 0, 'Customer B should receive personal emissions');

    // Customer A must not receive Customer B's token
    for (const em of aEmissions) {
      assert.notStrictEqual(em.data.customerName, 'Customer B');
    }
  });

  // --- TEST 12: Simultaneous Walk-ins & Queue Consistency ---
  await testCase('12. Simultaneous operations: handles multiple rapid entries with unique tokens without collision', async () => {
    const promises = [
      addWalkInCustomer({ salonId, customerName: 'Simultaneous 1', serviceId }),
      addWalkInCustomer({ salonId, customerName: 'Simultaneous 2', serviceId }),
      addWalkInCustomer({ salonId, customerName: 'Simultaneous 3', serviceId })
    ];

    const results = await Promise.all(promises);
    const tokens = results.map(r => r.tokenNumber);

    // Tokens must be strictly distinct
    const uniqueTokens = new Set(tokens);
    assert.strictEqual(uniqueTokens.size, 3, 'All simultaneous entries must receive distinct token numbers');
  });

  console.log('\n======================================================');
  console.log(`📊 RESULTS: ${passedTests}/${totalTests} tests passed (${Math.round((passedTests / totalTests) * 100)}%)`);
  console.log('======================================================\n');

  if (passedTests !== totalTests) {
    process.exit(1);
  }
}

runTests();
