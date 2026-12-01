const asyncHandler = require('../utils/asyncHandler');
const AppError = require('../utils/appError');
const { User, Salon, Service, Staff, Appointment, QueueEntry } = require('../models');

/**
 * @desc    Get Platform-level overview statistics (Admin only)
 * @route   GET /api/admin/overview
 * @access  Private (Admin)
 */
const getPlatformOverview = asyncHandler(async (req, res) => {
  const [
    totalUsers,
    customersCount,
    shopkeepersCount,
    staffCount,
    totalSalons,
    activeSalons,
    pendingSalons,
    totalAppointments,
    totalQueueTokens
  ] = await Promise.all([
    User.countDocuments(),
    User.countDocuments({ role: 'customer' }),
    User.countDocuments({ role: 'shopkeeper' }),
    User.countDocuments({ role: 'staff' }),
    Salon.countDocuments(),
    Salon.countDocuments({ status: 'active', approvalStatus: 'approved' }),
    Salon.countDocuments({ approvalStatus: 'pending' }),
    Appointment.countDocuments(),
    QueueEntry.countDocuments()
  ]);

  res.status(200).json({
    status: 'success',
    data: {
      users: {
        total: totalUsers,
        customers: customersCount,
        shopkeepers: shopkeepersCount,
        staff: staffCount
      },
      salons: {
        total: totalSalons,
        active: activeSalons,
        pending: pendingSalons
      },
      operations: {
        totalAppointments,
        totalQueueTokens
      }
    }
  });
});

/**
 * @desc    Get all users on the platform (Admin only)
 * @route   GET /api/admin/users
 * @access  Private (Admin)
 */
const getAllUsers = asyncHandler(async (req, res) => {
  const { role, status } = req.query;
  const query = {};

  if (role) query.role = role;
  if (status) query.accountStatus = status;

  const users = await User.find(query)
    .select('-password')
    .sort({ createdAt: -1 });

  res.status(200).json({
    status: 'success',
    results: users.length,
    data: users
  });
});

/**
 * @desc    Update user account status or role (Admin only)
 * @route   PATCH /api/admin/users/:id/status
 * @access  Private (Admin)
 */
const updateUserStatus = asyncHandler(async (req, res, next) => {
  const { accountStatus, role } = req.body;

  const user = await User.findById(req.params.id);
  if (!user) {
    res.status(404);
    throw new Error('User not found.');
  }

  // Prevent modifying own admin status to lock yourself out
  if (req.user._id.equals(user._id) && accountStatus && accountStatus !== 'active') {
    return next(new AppError('You cannot deactivate your own administrative account.', 400));
  }

  // Prevent demoting the single administrator to avoid system lockout
  if (req.user._id.equals(user._id) && role && role !== 'admin') {
    return next(new AppError('You cannot remove administrative privileges from your own account.', 400));
  }

  if (accountStatus) {
    const validStatuses = ['active', 'suspended', 'deactivated'];
    if (!validStatuses.includes(accountStatus)) {
      return next(new AppError(`Invalid account status. Valid: ${validStatuses.join(', ')}`, 400));
    }
    user.accountStatus = accountStatus;
  }

  if (role) {
    const validRoles = ['customer', 'shopkeeper', 'staff', 'admin'];
    if (!validRoles.includes(role)) {
      return next(new AppError(`Invalid role. Valid: ${validRoles.join(', ')}`, 400));
    }

    // Security Check: Only a single super administrator is allowed
    if (role === 'admin' && user.role !== 'admin') {
      const existingAdmin = await User.findOne({ role: 'admin', _id: { $ne: user._id } });
      if (existingAdmin) {
        return next(new AppError('Security Violation: Only one single Platform Administrator is permitted across the entire system.', 403));
      }
    }

    user.role = role;
  }

  await user.save();

  res.status(200).json({
    status: 'success',
    message: 'User updated successfully.',
    data: {
      _id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
      accountStatus: user.accountStatus
    }
  });
});

/**
 * @desc    Get all salons on platform (Admin only)
 * @route   GET /api/admin/salons
 * @access  Private (Admin)
 */
const getAllSalons = asyncHandler(async (req, res) => {
  const { status, approvalStatus } = req.query;
  const query = {};

  if (status) query.status = status;
  if (approvalStatus) query.approvalStatus = approvalStatus;

  const salons = await Salon.find(query)
    .populate('ownerId', 'name email phone')
    .sort({ createdAt: -1 });

  res.status(200).json({
    status: 'success',
    results: salons.length,
    data: salons
  });
});

/**
 * @desc    Update salon approval and active status (Admin only)
 * @route   PATCH /api/admin/salons/:id/approval
 * @access  Private (Admin)
 */
const updateSalonApproval = asyncHandler(async (req, res) => {
  const { approvalStatus, status } = req.body;

  const salon = await Salon.findById(req.params.id);
  if (!salon) {
    res.status(404);
    throw new Error('Salon not found.');
  }

  if (approvalStatus) {
    const validApprovals = ['pending', 'approved', 'rejected'];
    if (!validApprovals.includes(approvalStatus)) {
      res.status(400);
      throw new Error(`Invalid approval status. Valid: ${validApprovals.join(', ')}`);
    }
    salon.approvalStatus = approvalStatus;
    if (approvalStatus === 'approved') {
      salon.status = 'active';
    } else if (approvalStatus === 'rejected') {
      salon.status = 'inactive';
    }
  }

  if (status) {
    const validStatuses = ['active', 'inactive'];
    if (!validStatuses.includes(status)) {
      res.status(400);
      throw new Error(`Invalid status. Valid: ${validStatuses.join(', ')}`);
    }
    salon.status = status;
  }

  await salon.save();

  res.status(200).json({
    status: 'success',
    message: `Salon approval updated to '${salon.approvalStatus}' (${salon.status}).`,
    data: salon
  });
});

/**
 * @desc    Get Salon-specific analytics & business performance
 * @route   GET /api/salons/:salonId/analytics
 * @access  Private (Shopkeeper, Admin)
 */
const getSalonAnalytics = asyncHandler(async (req, res) => {
  const { salonId } = req.params;

  const salon = await Salon.findById(salonId);
  if (!salon) {
    res.status(404);
    throw new Error('Salon not found.');
  }

  // Authorization check
  const isOwner = req.user._id.equals(salon.ownerId);
  const isAdmin = req.user.role === 'admin';
  if (!isOwner && !isAdmin) {
    res.status(403);
    throw new Error('You are not authorized to view analytics for this salon.');
  }

  // Gather performance metrics
  const [
    appointments,
    queueEntries,
    servicesCount,
    staffCount
  ] = await Promise.all([
    Appointment.find({ salonId }).populate('serviceId', 'price durationMinutes'),
    QueueEntry.find({ salonId }),
    Service.countDocuments({ salonId, isActive: true }),
    Staff.countDocuments({ salonId, isActive: true })
  ]);

  let totalRevenue = 0;
  let completedAppointments = 0;
  let cancelledAppointments = 0;

  appointments.forEach(a => {
    if (a.status === 'completed') {
      completedAppointments++;
      totalRevenue += (a.serviceId?.price || 0);
    } else if (a.status === 'cancelled') {
      cancelledAppointments++;
    }
  });

  let totalWalkIns = 0;
  let completedQueueTokens = 0;
  queueEntries.forEach(q => {
    if (q.isWalkIn) totalWalkIns++;
    if (q.queueStatus === 'completed') completedQueueTokens++;
  });

  res.status(200).json({
    status: 'success',
    data: {
      salonName: salon.salonName,
      metrics: {
        totalAppointments: appointments.length,
        completedAppointments,
        cancelledAppointments,
        estimatedRevenue: totalRevenue,
        totalQueueTokens: queueEntries.length,
        completedQueueTokens,
        walkInCustomers: totalWalkIns,
        activeServicesCount: servicesCount,
        activeStaffCount: staffCount
      }
    }
  });
});

/**
 * @desc    Admin onboards a new salon along with owner credentials in one unified step
 * @route   POST /api/admin/salons/onboard
 * @access  Private (Admin only)
 */
const onboardSalonWithOwner = asyncHandler(async (req, res, next) => {
  const {
    ownerName,
    ownerEmail,
    ownerPhone,
    ownerPassword,
    existingOwnerId,
    salonName,
    description,
    address,
    city,
    state,
    pincode,
    phone,
    openingHours,
    closingHours,
    weeklyHolidays,
    latitude,
    longitude,
    images
  } = req.body;

  if (!salonName || !address || !city || !state || !pincode || !phone || !openingHours || !closingHours) {
    res.status(400);
    throw new Error('Please provide all required salon fields (name, address, city, state, pincode, phone, opening/closing hours).');
  }

  let owner = null;
  if (existingOwnerId) {
    owner = await User.findById(existingOwnerId);
    if (!owner) {
      res.status(404);
      throw new Error('Owner user not found with provided existingOwnerId.');
    }
  } else {
    if (!ownerName || !ownerEmail || !ownerPhone || !ownerPassword) {
      res.status(400);
      throw new Error('Please provide complete owner details: ownerName, ownerEmail, ownerPhone, and ownerPassword.');
    }

    const cleanEmail = ownerEmail.toLowerCase().trim();
    const existingUser = await User.findOne({ email: cleanEmail });
    if (existingUser) {
      res.status(409);
      throw new Error('An account with this owner email address already exists. Please use another email or link by existing ID.');
    }

    owner = await User.create({
      name: ownerName.trim(),
      email: cleanEmail,
      phone: ownerPhone.trim(),
      password: ownerPassword,
      role: 'shopkeeper',
      accountStatus: 'active'
    });
  }

  const lat = parseFloat(latitude !== undefined ? latitude : 28.7525);
  const lng = parseFloat(longitude !== undefined ? longitude : 77.5020);

  const salon = await Salon.create({
    ownerId: owner._id,
    salonName: salonName.trim(),
    description: description ? description.trim() : '',
    address: address.trim(),
    city: city.trim(),
    state: state.trim(),
    pincode: pincode.trim(),
    phone: phone.trim(),
    openingHours: openingHours.trim(),
    closingHours: closingHours.trim(),
    weeklyHolidays: Array.isArray(weeklyHolidays) ? weeklyHolidays : [],
    images: Array.isArray(images) ? images : [],
    location: {
      type: 'Point',
      coordinates: [lng, lat]
    },
    status: 'active',
    approvalStatus: 'approved'
  });

  res.status(201).json({
    status: 'success',
    message: `Salon "${salon.salonName}" and owner "${owner.name}" successfully onboarded by Platform Admin.`,
    salon,
    owner: {
      _id: owner._id,
      name: owner.name,
      email: owner.email,
      phone: owner.phone,
      role: owner.role
    }
  });
});

/**
 * @desc    Admin permanently removes any salon and all associated records (owners cannot delete)
 * @route   DELETE /api/admin/salons/:id
 * @access  Private (Admin only)
 */
const deleteSalonByAdmin = asyncHandler(async (req, res, next) => {
  if (req.user.role !== 'admin') {
    res.status(403);
    throw new Error('Forbidden: Salon owners are not permitted to delete salons. Only the Platform Administrator can remove a salon.');
  }

  const salon = await Salon.findById(req.params.id);
  if (!salon) {
    res.status(404);
    throw new Error('Salon not found.');
  }

  const salonId = salon._id;

  // Cascade delete all associated entities for clean database integrity
  await Promise.all([
    Salon.findByIdAndDelete(salonId),
    Service.deleteMany({ salonId }),
    Staff.deleteMany({ salonId }),
    Appointment.deleteMany({ salonId }),
    QueueEntry.deleteMany({ salonId })
  ]);

  res.status(200).json({
    status: 'success',
    message: `Salon "${salon.salonName}" and all associated services, stylists, appointments, and queue tokens were permanently removed by Administrator.`
  });
});

/**
 * @desc    Get all salons with full owner details, service catalogues, and stylists (Admin only)
 * @route   GET /api/admin/salons/detailed
 * @access  Private (Admin only)
 */
const getAllSalonsDetailed = asyncHandler(async (req, res) => {
  const salons = await Salon.find()
    .populate('ownerId', 'name email phone createdAt')
    .sort({ createdAt: -1 });

  const detailedSalons = await Promise.all(
    salons.map(async (salon) => {
      const sObj = salon.toObject ? salon.toObject() : { ...salon };
      const [services, staff, totalAppointments, completedAppointments] = await Promise.all([
        Service.find({ salonId: salon._id }),
        Staff.find({ salonId: salon._id }),
        Appointment.countDocuments({ salonId: salon._id }),
        Appointment.countDocuments({ salonId: salon._id, status: 'completed' })
      ]);

      sObj.services = services;
      sObj.staff = staff;
      sObj.stats = {
        totalAppointments,
        completedAppointments,
        servicesCount: services.length,
        staffCount: staff.length
      };

      return sObj;
    })
  );

  res.status(200).json({
    status: 'success',
    results: detailedSalons.length,
    data: detailedSalons
  });
});

/**
 * @desc    Get audit trail of all completed services across all salons (Admin only)
 * @route   GET /api/admin/services-audit
 * @access  Private (Admin only)
 */
const getCompletedServicesAudit = asyncHandler(async (req, res) => {
  const completedAppointments = await Appointment.find({ status: 'completed' })
    .populate('salonId', 'salonName address city phone')
    .populate('serviceId', 'serviceName category price durationMinutes')
    .populate('staffId', 'name roleTitle phone')
    .sort({ updatedAt: -1, appointmentDate: -1 });

  const auditRecords = completedAppointments.map(a => ({
    appointmentId: a._id,
    tokenNumber: a.tokenNumber,
    customerName: a.customerName || 'Walk-In Customer',
    customerPhone: a.customerPhone || '—',
    salonName: a.salonId?.salonName || 'Salon (Archived)',
    salonCity: a.salonId?.city || '—',
    serviceName: a.serviceId?.serviceName || 'Custom Treatment',
    category: a.serviceId?.category || 'General',
    price: a.serviceId?.price || 0,
    durationMinutes: a.serviceId?.durationMinutes || 30,
    stylistName: a.staffId?.name || 'Assigned Stylist',
    appointmentDate: a.appointmentDate,
    time: a.time,
    completedAt: a.updatedAt
  }));

  res.status(200).json({
    status: 'success',
    results: auditRecords.length,
    data: auditRecords
  });
});

module.exports = {
  getPlatformOverview,
  getAllUsers,
  updateUserStatus,
  getAllSalons,
  updateSalonApproval,
  getSalonAnalytics,
  onboardSalonWithOwner,
  deleteSalonByAdmin,
  getAllSalonsDetailed,
  getCompletedServicesAudit
};
