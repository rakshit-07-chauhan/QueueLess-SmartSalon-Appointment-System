const jwt = require('jsonwebtoken');
const env = require('../config/env');
const AppError = require('../utils/appError');
const asyncHandler = require('../utils/asyncHandler');
const { User, Salon } = require('../models');

/**
 * Protect Middleware: Verifies JWT token and attaches user to req.user
 */
const protect = asyncHandler(async (req, res, next) => {
  let token = null;

  // 1. Check for token in Authorization header (Bearer token)
  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer ')) {
    token = req.headers.authorization.split(' ')[1];
  } 
  // 2. Or check in HTTP-only cookies
  else if (req.cookies && req.cookies.queueless_token) {
    token = req.cookies.queueless_token;
  }

  if (!token) {
    return next(new AppError('You are not logged in. Please log in to gain access.', 401));
  }

  // 3. Verify token
  let decoded;
  try {
    decoded = jwt.verify(token, env.JWT_SECRET);
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return next(new AppError('Your session has expired. Please log in again.', 401));
    }
    return next(new AppError('Invalid authentication token. Please log in again.', 401));
  }

  // 4. Verify user still exists in database
  const currentUser = await User.findById(decoded.id);
  if (!currentUser) {
    return next(new AppError('The user belonging to this token no longer exists.', 401));
  }

  // 5. Verify user account is active
  if (currentUser.accountStatus !== 'active') {
    return next(
      new AppError(
        `Your account status is ${currentUser.accountStatus}. Please contact system support.`,
        403
      )
    );
  }

  // 6. Attach user to request
  req.user = currentUser;
  next();
});

/**
 * Role Authorization Middleware: Restricts access to specified roles
 * @param {...string} roles - e.g. 'shopkeeper', 'admin'
 */
const restrictTo = (...roles) => {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return next(
        new AppError(
          `Forbidden: You do not have permission to perform this action. Required role: [${roles.join(', ')}]`,
          403
        )
      );
    }
    next();
  };
};

/**
 * Salon Ownership Middleware: Verifies the authenticated user owns or works at the targeted salon
 */
const verifySalonOwnership = asyncHandler(async (req, res, next) => {
  // Admins can bypass salon ownership checks
  if (req.user.role === 'admin') {
    return next();
  }

  const salonId = req.params.salonId || req.params.id || req.body.salonId;
  if (!salonId) {
    return next(new AppError('Salon identifier is required for this operation.', 400));
  }

  const salon = await Salon.findById(salonId);
  if (!salon) {
    return next(new AppError('Salon not found with the provided ID.', 404));
  }

  const ownerId = salon.ownerId?._id || salon.ownerId;
  const isOwner = ownerId && req.user._id.toString() === ownerId.toString();

  if (req.user.role === 'shopkeeper') {
    if (!isOwner) {
      return next(
        new AppError('Forbidden: You can only manage salons that belong to your account.', 403)
      );
    }
  } else if (req.user.role === 'staff') {
    // If staff, verify assignment to this salon
    const { Staff } = require('../models');
    const staffRecord = await Staff.findOne({ salonId: salon._id, userId: req.user._id });
    if (!staffRecord && !isOwner) {
      return next(
        new AppError('Forbidden: You are not authorized to perform operations for this salon.', 403)
      );
    }
  } else {
    return next(new AppError('Forbidden: You do not have permission to manage this salon.', 403));
  }

  // Attach verified salon to request for downstream controller efficiency
  req.salon = salon;
  next();
});

/**
 * Optional Auth Middleware: If JWT is present and valid, attaches user to req.user.
 * If no token is provided or invalid, proceeds with req.user = null.
 */
const optionalAuth = asyncHandler(async (req, res, next) => {
  let token = null;

  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer ')) {
    token = req.headers.authorization.split(' ')[1];
  } else if (req.cookies && req.cookies.queueless_token) {
    token = req.cookies.queueless_token;
  }

  if (!token) {
    req.user = null;
    return next();
  }

  try {
    const decoded = jwt.verify(token, env.JWT_SECRET);
    const currentUser = await User.findById(decoded.id);
    if (currentUser && currentUser.accountStatus === 'active') {
      req.user = currentUser;
    } else {
      req.user = null;
    }
  } catch (err) {
    req.user = null;
  }

  next();
});

module.exports = {
  protect,
  optionalAuth,
  restrictTo,
  verifySalonOwnership
};
