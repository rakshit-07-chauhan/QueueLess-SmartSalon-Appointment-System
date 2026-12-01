const mongoose = require('mongoose');

const breakSchema = new mongoose.Schema(
  {
    startTime: {
      type: String,
      required: [true, 'Break start time is required'],
      match: [/^([01]\d|2[0-3]):([0-5]\d)$/, 'Break start time must be in HH:mm 24-hour format']
    },
    endTime: {
      type: String,
      required: [true, 'Break end time is required'],
      match: [/^([01]\d|2[0-3]):([0-5]\d)$/, 'Break end time must be in HH:mm 24-hour format']
    },
    label: {
      type: String,
      default: 'Lunch Break',
      trim: true
    }
  },
  { _id: false }
);

const staffSchema = new mongoose.Schema(
  {
    salonId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Salon',
      required: [true, 'Salon reference (salonId) is required'],
      index: true
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null, // Optional reference for staff portal login
      index: true
    },
    name: {
      type: String,
      required: [true, 'Staff member name is required'],
      trim: true,
      maxlength: [100, 'Staff name cannot exceed 100 characters']
    },
    phone: {
      type: String,
      trim: true,
      match: [/^[0-9]{10}$/, 'Staff phone must be a valid 10-digit number']
    },
    assignedServices: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Service'
      }
    ],
    workingSchedule: {
      startTime: {
        type: String,
        default: '09:00',
        match: [/^([01]\d|2[0-3]):([0-5]\d)$/, 'Schedule start time must be in HH:mm format']
      },
      endTime: {
        type: String,
        default: '20:00',
        match: [/^([01]\d|2[0-3]):([0-5]\d)$/, 'Schedule end time must be in HH:mm format']
      }
    },
    breaks: [breakSchema],
    weeklyHolidays: {
      type: [String],
      enum: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
      default: []
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true
    }
  },
  {
    timestamps: true
  }
);

// Compound indexes for scheduling and staff queries
staffSchema.index({ salonId: 1, isActive: 1 });
staffSchema.index({ salonId: 1, name: 1 });

const Staff = mongoose.model('Staff', staffSchema);

module.exports = Staff;
