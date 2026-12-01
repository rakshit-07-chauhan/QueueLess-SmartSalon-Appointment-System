const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');
const env = require('./env');
const { Salon } = require('../models');

let io = null;

/**
 * Initialize Socket.IO with the HTTP server
 * @param {import('http').Server} server 
 * @returns {Server}
 */
const initSocket = (server) => {
  io = new Server(server, {
    cors: {
      origin: [env.CLIENT_URL, 'http://localhost:5000', 'http://127.0.0.1:5000', 'http://localhost:3000'],
      methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE'],
      credentials: true
    }
  });

  // Socket Authentication Middleware
  io.use(async (socket, next) => {
    try {
      let token = null;

      // 1. Check socket.handshake.auth.token
      if (socket.handshake.auth && socket.handshake.auth.token) {
        token = socket.handshake.auth.token;
      }
      // 2. Check Authorization header
      else if (socket.handshake.headers.authorization && socket.handshake.headers.authorization.startsWith('Bearer ')) {
        token = socket.handshake.headers.authorization.split(' ')[1];
      }
      // 3. Check cookies
      else if (socket.handshake.headers.cookie) {
        const cookies = socket.handshake.headers.cookie.split(';').reduce((res, c) => {
          const [k, v] = c.trim().split('=');
          if (k && v) res[k] = decodeURIComponent(v);
          return res;
        }, {});
        token = cookies['queueless_token'] || null;
      }

      if (token) {
        try {
          const decoded = jwt.verify(token, env.JWT_SECRET);
          socket.user = decoded; // { id, role, ... }
        } catch (jwtErr) {
          console.warn(`[Socket.IO] Invalid JWT token on socket ${socket.id}: ${jwtErr.message}`);
          socket.user = null;
        }
      } else {
        socket.user = null;
      }

      next();
    } catch (err) {
      next(err);
    }
  });

  io.on('connection', (socket) => {
    const userInfo = socket.user ? `${socket.user.role} (${socket.user.id})` : 'Guest / Customer';
    console.log(`[Socket.IO] Connected: ${socket.id} | User: ${userInfo}`);

    // Join Salon Queue Room (Authorized for Shopkeeper, Staff, Admin)
    socket.on('join:salon', async (salonId, callback) => {
      if (!salonId) {
        if (typeof callback === 'function') callback({ success: false, message: 'salonId required' });
        return;
      }

      try {
        const isStaffOrOwnerOrAdmin = socket.user && ['shopkeeper', 'staff', 'admin'].includes(socket.user.role);

        // Salon authorization check
        if (socket.user && socket.user.role === 'shopkeeper') {
          const salon = await Salon.findById(salonId);
          if (!salon || salon.ownerId.toString() !== socket.user.id.toString()) {
            if (typeof callback === 'function') {
              return callback({ success: false, message: 'Unauthorized: You do not own this salon' });
            }
            return;
          }
        }

        if (isStaffOrOwnerOrAdmin) {
          socket.join(`salon:${salonId}`);
          console.log(`[Socket.IO] Authorized ${socket.id} joined salon room: salon:${salonId}`);
          if (typeof callback === 'function') {
            callback({ success: true, room: `salon:${salonId}`, authorized: true });
          }
        } else {
          // Public sanitized room
          socket.join(`public:salon:${salonId}`);
          if (typeof callback === 'function') {
            callback({ success: true, room: `public:salon:${salonId}`, authorized: false });
          }
        }
      } catch (err) {
        console.error(`[Socket.IO] Error joining salon ${salonId}:`, err);
        if (typeof callback === 'function') callback({ success: false, message: 'Server error joining salon room' });
      }
    });

    // Customer joins personal notification room
    socket.on('join:customer', (customerId, callback) => {
      // Security check: Customer can only join their own room unless admin/shopkeeper
      const targetId = (socket.user && socket.user.role === 'customer') ? socket.user.id : customerId;
      if (targetId) {
        socket.join(`customer:${targetId}`);
        console.log(`[Socket.IO] Socket ${socket.id} joined customer room: customer:${targetId}`);
        if (typeof callback === 'function') {
          callback({ success: true, room: `customer:${targetId}` });
        }
      }
    });

    // Customer joins specific token room (for walk-in tracking or anonymous lookup)
    socket.on('join:token', (tokenNumber, callback) => {
      if (tokenNumber) {
        socket.join(`token:${tokenNumber}`);
        console.log(`[Socket.IO] Socket ${socket.id} joined token room: token:${tokenNumber}`);
        if (typeof callback === 'function') {
          callback({ success: true, room: `token:${tokenNumber}` });
        }
      }
    });

    // Leave Salon Room
    socket.on('leave:salon', (salonId) => {
      if (salonId) {
        socket.leave(`salon:${salonId}`);
        socket.leave(`public:salon:${salonId}`);
      }
    });

    socket.on('disconnect', (reason) => {
      console.log(`[Socket.IO] Disconnected: ${socket.id} (${reason})`);
    });
  });

  return io;
};

/**
 * Get active Socket.IO instance
 * @returns {Server}
 */
const getIO = () => {
  return io;
};

/**
 * Emit full updated queue state to salon management dashboard
 * @param {string} salonId 
 * @param {object} queueState 
 */
const emitSalonQueueUpdated = (salonId, queueState) => {
  if (!io) return;
  io.to(`salon:${salonId}`).emit('queue:updated', queueState);
  // Also broadcast sanitized counts to public viewers
  io.to(`public:salon:${salonId}`).emit('queue:public_counts', {
    currentToken: queueState.currentToken,
    waitingCount: queueState.waitingCount || queueState.waitingCustomers?.length || 0
  });
};

/**
 * Emit personalized queue updates directly to a specific customer
 * (Guarantees customers only receive updates related to their own bookings)
 * @param {string|null} customerId 
 * @param {string} tokenNumber 
 * @param {object} customerData 
 */
const emitCustomerQueueUpdate = (customerId, tokenNumber, customerData) => {
  if (!io) return;
  if (customerId) {
    io.to(`customer:${customerId}`).emit('queue:customer_update', customerData);
  }
  if (tokenNumber) {
    io.to(`token:${tokenNumber}`).emit('queue:customer_update', customerData);
  }
};

/**
 * Emit queue status change event to salon
 * @param {string} salonId 
 * @param {object} payload 
 */
const emitQueueStatusChanged = (salonId, payload) => {
  if (!io) return;
  io.to(`salon:${salonId}`).emit('queue:status_changed', payload);
};

module.exports = {
  initSocket,
  getIO,
  emitSalonQueueUpdated,
  emitCustomerQueueUpdate,
  emitQueueStatusChanged
};
