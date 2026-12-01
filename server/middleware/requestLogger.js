/**
 * Lightweight HTTP request logger middleware
 */
const requestLogger = (req, res, next) => {
  const start = Date.now();
  const { method, originalUrl } = req;

  res.on('finish', () => {
    const duration = Date.now() - start;
    const statusCode = res.statusCode;
    const color = statusCode >= 500 ? '\x1b[31m' : statusCode >= 400 ? '\x1b[33m' : '\x1b[32m';
    const reset = '\x1b[0m';
    
    // Only log API routes and important requests to keep console clean
    if (originalUrl.startsWith('/api')) {
      console.log(`[HTTP] ${method} ${originalUrl} ${color}${statusCode}${reset} - ${duration}ms`);
    }
  });

  next();
};

module.exports = requestLogger;
