const cors = require('cors');
const env = require('../config/env');

const cleanClientUrl = (env.CLIENT_URL || '').replace(/\/+$/, '');

const allowedOrigins = [
  cleanClientUrl,
  'http://localhost:5000',
  'http://127.0.0.1:5000',
  'http://localhost:3000',
  'http://127.0.0.1:3000',
  'http://localhost:5500',
  'http://127.0.0.1:5500' // Live Server default
].filter(Boolean);

const corsOptionsDelegate = (req, callback) => {
  const origin = req.header('Origin');
  const host = req.header('Host');
  const isSameHost =
    origin &&
    host &&
    (origin === `https://${host}` || origin === `http://${host}`);

  const baseOptions = {
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'Accept']
  };

  // Allow requests with no origin (curl, mobile apps), same-host requests, or explicit allowlist
  if (!origin || isSameHost || allowedOrigins.includes(origin.replace(/\/+$/, ''))) {
    return callback(null, { ...baseOptions, origin: true });
  }

  return callback(new Error(`CORS policy does not allow access from origin: ${origin}`));
};

module.exports = cors(corsOptionsDelegate);
