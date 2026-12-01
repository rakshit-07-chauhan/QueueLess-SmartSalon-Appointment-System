const { Salon, Service, Staff, Appointment, QueueEntry } = require('../models');
const AppError = require('../utils/appError');
const asyncHandler = require('../utils/asyncHandler');

/**
 * Calculate spherical distance in meters between two coordinates
 */
const calculateHaversineDistance = (lat1, lon1, lat2, lon2) => {
  const R = 6371000; // meters
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
};

/**
 * Format raw meters into human-readable distance string
 * @param {number} meters 
 * @returns {string} e.g. "450 m" or "1.5 km"
 */
const formatDistance = (meters) => {
  if (typeof meters !== 'number') return '';
  if (meters < 1000) {
    return `${Math.round(meters)} m`;
  }
  return `${(meters / 1000).toFixed(1)} km`;
};

/**
 * @route   GET /api/salons/nearby
 * @desc    Find active, approved salons within selected radius (1-2 KM)
 * @access  Public
 */
const getNearbySalons = asyncHandler(async (req, res, next) => {
  const { lat, lng, radiusKm } = req.query;

  // 1. Validate Coordinates
  if (lat === undefined || lng === undefined) {
    return next(new AppError('Latitude (lat) and longitude (lng) query parameters are required.', 400));
  }

  const latitude = parseFloat(lat);
  const longitude = parseFloat(lng);

  if (isNaN(latitude) || latitude < -90 || latitude > 90) {
    return next(new AppError('Invalid latitude. Latitude must be a numeric value between -90 and 90.', 400));
  }

  if (isNaN(longitude) || longitude < -180 || longitude > 180) {
    return next(new AppError('Invalid longitude. Longitude must be a numeric value between -180 and 180.', 400));
  }

  // 2. Validate Radius (default: 2 km; max: 20 km)
  let radius = 2;
  if (radiusKm !== undefined) {
    radius = parseFloat(radiusKm);
    if (isNaN(radius) || radius <= 0 || radius > 20) {
      return next(new AppError('Radius must be a positive number up to 20 km.', 400));
    }
  }

  const maxDistanceMeters = radius * 1000;

  // 3. Execute Geospatial Aggregation Pipeline ($geoNear)
  const nearbySalons = await Salon.aggregate([
    {
      $geoNear: {
        near: {
          type: 'Point',
          coordinates: [longitude, latitude] // GeoJSON strictly in [longitude, latitude] order
        },
        distanceField: 'distance', // Output field with distance in meters
        maxDistance: maxDistanceMeters,
        spherical: true,
        query: {
          status: 'active',
          approvalStatus: 'approved'
        }
      }
    },
    // Populate service summary for cards
    {
      $lookup: {
        from: 'services',
        let: { sId: '$_id' },
        pipeline: [
          {
            $match: {
              $expr: {
                $and: [
                  { $eq: ['$salonId', '$$sId'] },
                  { $eq: ['$isActive', true] }
                ]
              }
            }
          },
          { $project: { serviceName: 1, price: 1, durationMinutes: 1, category: 1 } },
          { $limit: 4 }
        ],
        as: 'servicesSummary'
      }
    },
    {
      $sort: { distance: 1 } // Sort nearest first
    }
  ]);

  // 4. Format Output with Human-Readable Distance and Metadata
  const formattedSalons = nearbySalons.map((salon) => ({
    _id: salon._id,
    salonName: salon.salonName,
    description: salon.description,
    address: salon.address,
    city: salon.city,
    state: salon.state,
    pincode: salon.pincode,
    phone: salon.phone,
    images: salon.images && salon.images.length > 0 ? salon.images : ['https://images.unsplash.com/photo-1560066984-138dadb4c035?auto=format&fit=crop&w=600&q=80'],
    openingHours: salon.openingHours,
    closingHours: salon.closingHours,
    weeklyHolidays: salon.weeklyHolidays || [],
    location: salon.location,
    distanceMeters: Math.round(salon.distance),
    distanceFormatted: formatDistance(salon.distance),
    services: salon.servicesSummary || []
  }));

  res.status(200).json({
    success: true,
    count: formattedSalons.length,
    radiusKm: radius,
    customerLocation: {
      latitude,
      longitude
    },
    salons: formattedSalons
  });
});

/**
 * @route   GET /api/salons/:id
 * @desc    Get detailed public salon profile with full service catalogue, staff roster, and distance
 * @access  Public
 */
const getSalonById = asyncHandler(async (req, res, next) => {
  const salon = await Salon.findById(req.params.id);

  if (!salon) {
    return next(new AppError('Salon not found with the requested ID.', 404));
  }

  // Calculate distance if customer lat and lng query params are supplied
  let distanceMeters = null;
  let distanceFormatted = null;
  const { lat, lng } = req.query;

  if (lat !== undefined && lng !== undefined && salon.location && salon.location.coordinates) {
    const cLat = parseFloat(lat);
    const cLng = parseFloat(lng);
    const [sLng, sLat] = salon.location.coordinates;
    if (!isNaN(cLat) && !isNaN(cLng) && !isNaN(sLat) && !isNaN(sLng)) {
      distanceMeters = calculateHaversineDistance(cLat, cLng, sLat, sLng);
      distanceFormatted = formatDistance(distanceMeters);
    }
  }

  // Fetch active services and active staff
  const services = await Service.find({ salonId: salon._id, isActive: true }).sort({ category: 1, price: 1 });
  const staff = await Staff.find({ salonId: salon._id, isActive: true }).select('name roleTitle workingSchedule breaks weeklyHolidays assignedServices phone');

  // Compute live operating status for today
  const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const now = new Date();
  const currentDayName = days[now.getDay()];
  const isHolidayToday = salon.weeklyHolidays && salon.weeklyHolidays.includes(currentDayName);

  res.status(200).json({
    success: true,
    salon: {
      ...salon.toObject(),
      distanceMeters,
      distanceFormatted,
      currentDay: currentDayName,
      isHolidayToday,
      isOpenToday: !isHolidayToday && salon.status === 'active',
      services,
      staff
    }
  });
});

/**
 * @route   GET /api/salons/:id/hours
 * @desc    Get salon operating hours, weekly holidays, and current open/closed status
 * @access  Public
 */
const getSalonWorkingHours = asyncHandler(async (req, res, next) => {
  const salon = await Salon.findById(req.params.id).select('salonName openingHours closingHours weeklyHolidays status');
  if (!salon) {
    return next(new AppError('Salon not found with the requested ID.', 404));
  }

  const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const now = new Date();
  const currentDayName = days[now.getDay()];
  const isHolidayToday = salon.weeklyHolidays && salon.weeklyHolidays.includes(currentDayName);

  res.status(200).json({
    success: true,
    salonId: salon._id,
    salonName: salon.salonName,
    openingHours: salon.openingHours,
    closingHours: salon.closingHours,
    weeklyHolidays: salon.weeklyHolidays || [],
    currentDay: currentDayName,
    isHolidayToday,
    isOpenToday: !isHolidayToday && salon.status === 'active'
  });
});

/**
 * @route   POST /api/salons
 * @desc    Register a new salon under the authenticated shopkeeper
 * @access  Protected (Shopkeeper / Admin)
 */
const createSalon = asyncHandler(async (req, res, next) => {
  const {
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
    location,
    latitude,
    longitude,
    images
  } = req.body;

  if (!salonName || !address || !city || !state || !pincode || !phone || !openingHours || !closingHours) {
    return next(new AppError('Please provide all required salon fields.', 400));
  }

  // Determine GeoJSON Coordinates
  let coords = null;
  if (location && Array.isArray(location.coordinates) && location.coordinates.length === 2) {
    coords = location.coordinates;
  } else if (latitude !== undefined && longitude !== undefined) {
    coords = [parseFloat(longitude), parseFloat(latitude)];
  }

  if (!coords || isNaN(coords[0]) || isNaN(coords[1])) {
    return next(new AppError('Valid location coordinates [longitude, latitude] are required to register a salon.', 400));
  }

  const salon = await Salon.create({
    ownerId: req.user._id,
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
      coordinates: coords
    },
    status: 'active',
    approvalStatus: 'approved'
  });

  res.status(201).json({
    success: true,
    message: 'Salon registered successfully!',
    salon
  });
});

/**
 * @route   GET /api/salons/mine
 * @desc    Get all salons owned by the authenticated shopkeeper
 * @access  Protected (Shopkeeper / Admin)
 */
const getMySalons = asyncHandler(async (req, res) => {
  const query = req.user.role === 'admin' ? {} : { ownerId: req.user._id };
  const salons = await Salon.find(query).sort({ createdAt: -1 });

  res.status(200).json({
    success: true,
    count: salons.length,
    salons
  });
});

/**
 * @route   PATCH /api/salons/:id
 * @desc    Update salon details, coordinates, hours, or status
 * @access  Protected (Shopkeeper owner / Admin)
 */
const updateSalon = asyncHandler(async (req, res, next) => {
  const allowedFields = [
    'salonName',
    'description',
    'address',
    'city',
    'state',
    'pincode',
    'phone',
    'openingHours',
    'closingHours',
    'weeklyHolidays',
    'status',
    'images'
  ];

  const updates = {};
  for (const field of allowedFields) {
    if (req.body[field] !== undefined) {
      updates[field] = req.body[field];
    }
  }

  // Handle coordinates update
  if (req.body.longitude !== undefined && req.body.latitude !== undefined) {
    updates.location = {
      type: 'Point',
      coordinates: [parseFloat(req.body.longitude), parseFloat(req.body.latitude)]
    };
  }

  const salon = await Salon.findByIdAndUpdate(req.params.id, updates, {
    new: true,
    runValidators: true
  });

  if (!salon) {
    return next(new AppError('Salon not found.', 404));
  }

  res.status(200).json({
    success: true,
    message: 'Salon profile updated successfully.',
    salon
  });
});

/**
 * @route   DELETE /api/salons/:id
 * @desc    Permanently delete a salon (Admin only - shopkeepers are strictly forbidden)
 * @access  Protected (Admin only)
 */
const deleteSalon = asyncHandler(async (req, res, next) => {
  if (req.user.role !== 'admin') {
    return next(
      new AppError(
        'Forbidden: Salon owners are not permitted to delete salons. Only the Platform Administrator can remove a salon.',
        403
      )
    );
  }

  const salon = await Salon.findById(req.params.id);
  if (!salon) {
    return next(new AppError('Salon not found.', 404));
  }

  const salonId = salon._id;
  await Promise.all([
    Salon.findByIdAndDelete(salonId),
    Service.deleteMany({ salonId }),
    Staff.deleteMany({ salonId }),
    Appointment.deleteMany({ salonId }),
    QueueEntry.deleteMany({ salonId })
  ]);

  res.status(200).json({
    success: true,
    message: `Salon "${salon.salonName}" and all associated records permanently removed by Administrator.`
  });
});

module.exports = {
  getNearbySalons,
  getSalonById,
  getSalonWorkingHours,
  createSalon,
  getMySalons,
  updateSalon,
  deleteSalon
};
