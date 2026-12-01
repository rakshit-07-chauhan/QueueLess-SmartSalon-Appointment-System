const mongoose = require('mongoose');

const salonSchema = new mongoose.Schema(
  {
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Salon ownerId is required'],
      index: true
    },
    salonName: {
      type: String,
      required: [true, 'Salon name is required'],
      trim: true,
      maxlength: [120, 'Salon name cannot exceed 120 characters']
    },
    description: {
      type: String,
      trim: true,
      maxlength: [1000, 'Description cannot exceed 1000 characters']
    },
    address: {
      type: String,
      required: [true, 'Street address is required'],
      trim: true
    },
    city: {
      type: String,
      required: [true, 'City is required'],
      trim: true
    },
    state: {
      type: String,
      required: [true, 'State is required'],
      trim: true
    },
    pincode: {
      type: String,
      required: [true, 'Pincode is required'],
      trim: true,
      match: [/^[0-9]{6}$/, 'Pincode must be a valid 6-digit postal code']
    },
    location: {
      type: {
        type: String,
        enum: ['Point'],
        default: 'Point',
        required: true
      },
      coordinates: {
        type: [Number], // Stored strictly in GeoJSON order: [longitude, latitude]
        required: [true, 'Coordinates [longitude, latitude] are required'],
        validate: {
          validator: function (coords) {
            if (!Array.isArray(coords) || coords.length !== 2) return false;
            const [lng, lat] = coords;
            return (
              typeof lng === 'number' &&
              typeof lat === 'number' &&
              lng >= -180 &&
              lng <= 180 &&
              lat >= -90 &&
              lat <= 90
            );
          },
          message: 'Coordinates must be [longitude, latitude] within valid ranges (-180..180, -90..90)'
        }
      }
    },
    phone: {
      type: String,
      required: [true, 'Salon phone number is required'],
      trim: true
    },
    images: {
      type: [String],
      default: []
    },
    openingHours: {
      type: String,
      required: [true, 'Opening hours are required (e.g. "09:00")'],
      match: [/^([01]\d|2[0-3]):([0-5]\d)$/, 'Opening hours must be in HH:mm 24-hour format']
    },
    closingHours: {
      type: String,
      required: [true, 'Closing hours are required (e.g. "21:00")'],
      match: [/^([01]\d|2[0-3]):([0-5]\d)$/, 'Closing hours must be in HH:mm 24-hour format']
    },
    weeklyHolidays: {
      type: [String],
      enum: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
      default: []
    },
    status: {
      type: String,
      enum: {
        values: ['active', 'inactive', 'closed'],
        message: '{VALUE} is not a valid salon status'
      },
      default: 'active',
      index: true
    },
    approvalStatus: {
      type: String,
      enum: {
        values: ['pending', 'approved', 'rejected'],
        message: '{VALUE} is not a valid approval status'
      },
      default: 'approved',
      index: true
    }
  },
  {
    timestamps: true
  }
);

// Geospatial 2dsphere index for location-based nearby discovery ($near / $geoNear)
salonSchema.index({ location: '2dsphere' });

// Compound and individual indexes for query optimization
salonSchema.index({ ownerId: 1, status: 1 });
salonSchema.index({ city: 1, status: 1 });
salonSchema.index({ approvalStatus: 1, status: 1 });

const Salon = mongoose.model('Salon', salonSchema);

module.exports = Salon;
