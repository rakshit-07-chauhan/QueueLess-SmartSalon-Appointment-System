const AppError = require('../utils/appError');

/**
 * 404 Route Not Found Middleware
 */
const notFoundHandler = (req, res, next) => {
  // If requesting an API route that doesn't exist, pass AppError to errorHandler
  if (req.originalUrl.startsWith('/api')) {
    return next(new AppError(`API endpoint not found: ${req.method} ${req.originalUrl}`, 404));
  }

  // For non-API routes, return clean 404 JSON or page
  res.status(404).json({
    success: false,
    message: `Resource not found: ${req.method} ${req.originalUrl}`
  });
};

module.exports = notFoundHandler;
