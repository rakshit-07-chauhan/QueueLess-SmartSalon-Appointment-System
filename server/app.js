const express = require('express');
const path = require('path');
const cookieParser = require('cookie-parser');
const corsMiddleware = require('./middleware/corsMiddleware');
const requestLogger = require('./middleware/requestLogger');
const notFoundHandler = require('./middleware/notFoundHandler');
const errorHandler = require('./middleware/errorHandler');
const mongoSanitize = require('./middleware/mongoSanitize');
const { apiRateLimiter, authRateLimiter } = require('./middleware/rateLimiter');
const apiRoutes = require('./routes/api');
const authRoutes = require('./routes/authRoutes');
const salonRoutes = require('./routes/salonRoutes');
const serviceRoutes = require('./routes/serviceRoutes');
const staffRoutes = require('./routes/staffRoutes');
const bookingRoutes = require('./routes/bookingRoutes');
const queueRoutes = require('./routes/queueRoutes');
const adminRoutes = require('./routes/adminRoutes');
const uploadRoutes = require('./routes/uploadRoutes');

const app = express();

// Trust reverse proxy headers (Render, Railway, Nginx) for accurate HTTPS & IP rate-limiting
app.set('trust proxy', 1);

// 1. CORS Configuration
app.use(corsMiddleware);

// 2. Body & Cookie Parsing Middleware
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(cookieParser());

// 3. Security Hardening Middleware: NoSQL Injection Sanitization
app.use(mongoSanitize);

// 4. Rate Limiting Protection (DoS & Brute-force Prevention)
app.use('/api', apiRateLimiter);
app.use('/api/auth', authRateLimiter);

// 5. HTTP Request Logging Middleware
app.use(requestLogger);

// 6. Static Frontend and Uploads Handling
const clientPath = path.join(__dirname, '../client');
const uploadsPath = path.join(__dirname, 'uploads');

app.use(express.static(clientPath));
app.use('/uploads', express.static(uploadsPath));

// 7. Database Readiness Middleware (Prevents 10s buffering timeout when Atlas is disconnected)
const mongoose = require('mongoose');
app.use('/api', (req, res, next) => {
  // Allow health & diagnostics through regardless of DB status
  if (req.path === '/health' || req.path === '/test') {
    return next();
  }

  if (mongoose.connection.readyState !== 1) {
    return res.status(503).json({
      success: false,
      message: 'MongoDB Atlas connection is currently unavailable. Your current IP address is likely not whitelisted in MongoDB Atlas.',
      error: 'Database connection failed',
      solution: 'Log in to https://cloud.mongodb.com -> Network Access -> Add IP Address -> Allow Access from Anywhere (0.0.0.0/0).'
    });
  }
  next();
});

// 8. Mount API Routes
app.use('/api', apiRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/salons', salonRoutes);
app.use('/api/services', serviceRoutes);
app.use('/api/staff', staffRoutes);
app.use('/api/appointments', bookingRoutes);
app.use('/api/queue', queueRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/upload', uploadRoutes);

// 6. Centralized 404 Route Handler
app.use(notFoundHandler);

// 7. Centralized Global Error Handler
app.use(errorHandler);

module.exports = app;
