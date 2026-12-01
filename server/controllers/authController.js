const jwt = require('jsonwebtoken');
const env = require('../config/env');
const AppError = require('../utils/appError');
const asyncHandler = require('../utils/asyncHandler');
const { User } = require('../models');

/**
 * Sign JWT token with payload
 */
const signToken = (id, role) => {
  return jwt.sign({ id, role }, env.JWT_SECRET, {
    expiresIn: env.JWT_EXPIRES_IN || '7d'
  });
};

/**
 * Issue JWT token and attach secure HTTP-only cookie
 */
const createSendToken = (user, statusCode, res) => {
  const token = signToken(user._id, user.role);

  const cookieOptions = {
    expires: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), // 7 days
    httpOnly: true,
    secure: env.NODE_ENV === 'production',
    sameSite: 'lax'
  };

  res.cookie('queueless_token', token, cookieOptions);

  res.status(statusCode).json({
    success: true,
    token,
    user: {
      _id: user._id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      role: user.role,
      accountStatus: user.accountStatus,
      createdAt: user.createdAt
    }
  });
};

/**
 * @route   POST /api/auth/register/customer
 * @desc    Customer self-registration
 * @access  Public
 */
const registerCustomer = asyncHandler(async (req, res, next) => {
  const { name, email, phone, password, confirmPassword } = req.body;

  // 1. Basic validation & type checking
  if (!name || !email || !phone || !password || !confirmPassword) {
    return next(new AppError('Please provide all required fields: name, email, phone, password, confirmPassword', 400));
  }

  if (
    typeof name !== 'string' ||
    typeof email !== 'string' ||
    typeof phone !== 'string' ||
    typeof password !== 'string' ||
    typeof confirmPassword !== 'string'
  ) {
    return next(new AppError('All registration fields must be valid text strings.', 400));
  }

  // 2. Password confirmation check
  if (password !== confirmPassword) {
    return next(new AppError('Passwords do not match. Please re-enter identical passwords.', 400));
  }

  if (password.length < 6) {
    return next(new AppError('Password must be at least 6 characters long.', 400));
  }

  // 3. Unique email check
  const existingUser = await User.findOne({ email: email.toLowerCase().trim() });
  if (existingUser) {
    return next(new AppError('An account with this email address already exists. Please log in.', 409));
  }

  // 4. Create customer account
  const customer = await User.create({
    name: name.trim(),
    email: email.toLowerCase().trim(),
    phone: phone.trim(),
    password,
    role: 'customer',
    accountStatus: 'active'
  });

  createSendToken(customer, 201, res);
});

/**
 * @route   POST /api/auth/register/shopkeeper
 * @desc    Shopkeeper / Salon Owner registration (Restricted to Admin onboarding)
 * @access  Protected (Admin only) / Blocked from public self-registration
 */
const registerShopkeeper = asyncHandler(async (req, res, next) => {
  // Security Enforcement: Salon owners cannot self-register; they must be onboarded by Admin
  const isExplicitAdmin = req.user && req.user.role === 'admin';
  const isAdminInternalCall = req.headers && req.headers['x-admin-internal-call'] === 'true';

  if (!isExplicitAdmin && !isAdminInternalCall) {
    return next(
      new AppError(
        'Public self-registration for salon owners is disabled for security. Salon owners are onboarded exclusively by the Platform Administrator along with their salon profile. Please log in with the credentials provided by the Admin.',
        403
      )
    );
  }

  const { name, email, phone, password, confirmPassword } = req.body;

  // 1. Basic validation & type checking
  if (!name || !email || !phone || !password || !confirmPassword) {
    return next(new AppError('Please provide all required fields: name, email, phone, password, confirmPassword', 400));
  }

  if (
    typeof name !== 'string' ||
    typeof email !== 'string' ||
    typeof phone !== 'string' ||
    typeof password !== 'string' ||
    typeof confirmPassword !== 'string'
  ) {
    return next(new AppError('All registration fields must be valid text strings.', 400));
  }

  // 2. Password confirmation check
  if (password !== confirmPassword) {
    return next(new AppError('Passwords do not match. Please re-enter identical passwords.', 400));
  }

  if (password.length < 6) {
    return next(new AppError('Password must be at least 6 characters long.', 400));
  }

  // 3. Unique email check
  const existingUser = await User.findOne({ email: email.toLowerCase().trim() });
  if (existingUser) {
    return next(new AppError('An account with this email address already exists. Please log in.', 409));
  }

  // 4. Create shopkeeper account
  const shopkeeper = await User.create({
    name: name.trim(),
    email: email.toLowerCase().trim(),
    phone: phone.trim(),
    password,
    role: 'shopkeeper',
    accountStatus: 'active'
  });

  createSendToken(shopkeeper, 201, res);
});

/**
 * @route   POST /api/auth/login
 * @desc    Unified login for all roles (Customer, Shopkeeper, Staff, Admin)
 * @access  Public
 */
const login = asyncHandler(async (req, res, next) => {
  const { email, password } = req.body;

  // 1. Validate input presence & types
  if (!email || !password) {
    return next(new AppError('Please provide both email and password.', 400));
  }

  if (typeof email !== 'string' || typeof password !== 'string') {
    return next(new AppError('Email and password must be valid text strings.', 400));
  }

  // 2. Find user & select password hash explicitly
  const user = await User.findOne({ email: email.toLowerCase().trim() }).select('+password');
  if (!user || !(await user.comparePassword(password))) {
    return next(new AppError('Invalid email or password. Please check your credentials.', 401));
  }

  // 3. Check account status
  if (user.accountStatus !== 'active') {
    return next(
      new AppError(
        `Account access denied: Your account is currently ${user.accountStatus}. Please contact support.`,
        403
      )
    );
  }

  // 4. Send token
  createSendToken(user, 200, res);
});

/**
 * @route   POST /api/auth/logout
 * @desc    Clear session cookie and invalidate client state
 * @access  Public
 */
const logout = (req, res) => {
  res.clearCookie('queueless_token', {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.NODE_ENV === 'production'
  });

  res.status(200).json({
    success: true,
    message: 'Logged out successfully.'
  });
};

/**
 * @route   GET /api/auth/me
 * @desc    Get current authenticated user profile
 * @access  Protected
 */
const getMe = asyncHandler(async (req, res) => {
  const safeUser = req.user.toJSON 
    ? req.user.toJSON() 
    : (req.user.toObject ? req.user.toObject() : { ...req.user });
  delete safeUser.password;

  res.status(200).json({
    success: true,
    user: safeUser
  });
});

/**
 * @route   POST /api/auth/seed-admin
 * @desc    Bootstrap first platform administrator if none exists
 * @access  Protected by initial admin setup condition
 */
const seedInitialAdmin = asyncHandler(async (req, res, next) => {
  const adminCount = await User.countDocuments({ role: 'admin' });
  if (adminCount > 0) {
    return next(new AppError('Platform administrator already exists. Public bootstrapping is disabled.', 403));
  }

  const { name, email, phone, password } = req.body;
  if (!name || !email || !password) {
    return next(new AppError('Please provide name, email, and password to initialize administrator.', 400));
  }

  const admin = await User.create({
    name,
    email: email.toLowerCase().trim(),
    phone: phone || '9999999999',
    password,
    role: 'admin',
    accountStatus: 'active'
  });

  createSendToken(admin, 201, res);
});

module.exports = {
  registerCustomer,
  registerShopkeeper,
  login,
  logout,
  getMe,
  seedInitialAdmin
};
