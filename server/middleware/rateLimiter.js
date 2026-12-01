/**
 * QueueLess - Sliding Window Rate Limiter Middleware
 * Protects endpoints against brute-force attacks, credential stuffing, and DoS.
 */

function createRateLimiter({
  windowMs = 15 * 60 * 1000,
  max = 100,
  message = 'Too many requests, please try again later.'
}) {
  const requests = new Map(); // ip -> array of millisecond timestamps

  // Periodically clean up stale IP entries every 5 minutes
  setInterval(() => {
    const now = Date.now();
    const windowStart = now - windowMs;
    for (const [ip, timestamps] of requests.entries()) {
      const active = timestamps.filter(t => t > windowStart);
      if (active.length === 0) {
        requests.delete(ip);
      } else {
        requests.set(ip, active);
      }
    }
  }, 5 * 60 * 1000).unref();

  return (req, res, next) => {
    // In test environment or when header present, allow bypass
    if (process.env.NODE_ENV === 'test' && req.headers && req.headers['x-bypass-rate-limit']) {
      return next();
    }

    const ip = req.ip || req.connection?.remoteAddress || req.socket?.remoteAddress || '127.0.0.1';
    const now = Date.now();
    const windowStart = now - windowMs;

    let timestamps = requests.get(ip) || [];
    timestamps = timestamps.filter(t => t > windowStart);

    if (timestamps.length >= max) {
      return res.status(429).json({
        success: false,
        message,
        retryAfterMinutes: Math.ceil((timestamps[0] + windowMs - now) / 60000)
      });
    }

    timestamps.push(now);
    requests.set(ip, timestamps);
    next();
  };
}

module.exports = {
  createRateLimiter,
  authRateLimiter: createRateLimiter({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 20,                  // max 20 login/register requests per 15 min per IP
    message: 'Too many authentication attempts from this IP address. Please try again after 15 minutes.'
  }),
  apiRateLimiter: createRateLimiter({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 500,                 // max 500 API requests per 15 min per IP
    message: 'Too many API requests from this IP address. Please slow down.'
  })
};
