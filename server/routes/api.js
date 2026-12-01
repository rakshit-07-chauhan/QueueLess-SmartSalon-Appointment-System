const express = require('express');
const mongoose = require('mongoose');
const env = require('../config/env');
const { getIO } = require('../config/socket');

const router = express.Router();

/**
 * @route   GET /api/health
 * @desc    System health check & diagnostics
 * @access  Public
 */
router.get('/health', (req, res) => {
  const dbStatusMap = {
    0: 'disconnected',
    1: 'connected',
    2: 'connecting',
    3: 'disconnecting'
  };

  const dbState = mongoose.connection.readyState;
  let socketReady = false;
  try {
    socketReady = !!getIO();
  } catch (e) {
    socketReady = false;
  }

  res.status(200).json({
    success: true,
    service: 'QueueLess API Service',
    uptime: `${process.uptime().toFixed(1)} seconds`,
    timestamp: new Date().toISOString(),
    environment: env.NODE_ENV,
    database: {
      status: dbStatusMap[dbState] || 'unknown',
      connected: dbState === 1
    },
    realtime: {
      socketIO: socketReady ? 'active' : 'inactive'
    }
  });
});

/**
 * @route   GET /api/test
 * @desc    API connectivity verification endpoint for frontend
 * @access  Public
 */
router.get('/test', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'Welcome to QueueLess API — Smart Salon Appointment & Queue Management System',
    version: '1.0.0',
    serverTime: new Date().toISOString()
  });
});

module.exports = router;
