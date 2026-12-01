const mongoose = require('mongoose');

const appointmentSchema = new mongoose.Schema(
  {
    customerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: false, // Optional for guest customer bookings
      index: true
    },
    customerName: {
      type: String,
      trim: true,
      default: 'Customer'
    },
    customerPhone: {
      type: String,
      trim: true,
      index: true
    },
    salonId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Salon',
      required: [true, 'Salon reference (salonId) is required'],
      index: true
    },
    serviceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Service',
      required: [true, 'Service reference (serviceId) is required']
    },
    staffId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Staff',
      required: [true, 'Staff reference (staffId) is required'],
      index: true
    },
    appointmentDate: {
      type: String, // 'YYYY-MM-DD'
      required: [true, 'Appointment date (YYYY-MM-DD) is required'],
      match: [/^\d{4}-\d{2}-\d{2}$/, 'Date format must be YYYY-MM-DD'],
      index: true
    },
    startAt: {
      type: Date,
      required: [true, 'Start time (startAt UTC) is required'],
      index: true
    },
    endAt: {
      type: Date,
      required: [true, 'End time (endAt UTC) is required'],
      index: true,
      validate: {
        validator: function (value) {
          return this.startAt ? value > this.startAt : true;
        },
        message: 'End time (endAt) must be strictly after start time (startAt)'
      }
    },
    status: {
      type: String,
      enum: {
        values: ['scheduled', 'confirmed', 'in-queue', 'in-service', 'completed', 'cancelled', 'no-show', 'rejected'],
        message: '{VALUE} is not a valid appointment status'
      },
      default: 'scheduled',
      index: true
    },
    tokenNumber: {
      type: String,
      required: [true, 'Token number is required (e.g. "Q-101")'],
      trim: true
    },
    bookingReference: {
      type: String,
      unique: true,
      sparse: true,
      index: true
    },
    notes: {
      type: String,
      trim: true,
      maxlength: [500, 'Notes cannot exceed 500 characters']
    }
  },
  {
    timestamps: true
  }
);

// Compound indexes for scheduling, conflict-detection and queries
appointmentSchema.index({ staffId: 1, startAt: 1, endAt: 1, status: 1 });
appointmentSchema.index({ staffId: 1, appointmentDate: 1, status: 1 });
appointmentSchema.index({ salonId: 1, appointmentDate: 1, status: 1 });
appointmentSchema.index({ customerId: 1, appointmentDate: 1 });
appointmentSchema.index({ salonId: 1, tokenNumber: 1 });

/**
 * Static method to detect overlapping active appointments for a stylist
 * Overlap condition: (existingStart < requestedEnd) && (existingEnd > requestedStart)
 * @param {mongoose.Types.ObjectId} staffId
 * @param {Date} startAt
 * @param {Date} endAt
 * @param {mongoose.Types.ObjectId} [excludeAppointmentId]
 * @returns {Promise<boolean>} True if conflicting booking exists, false if slot is free
 */
appointmentSchema.statics.hasConflict = async function (staffId, startAt, endAt, excludeAppointmentId = null) {
  const query = {
    staffId,
    status: { $in: ['scheduled', 'confirmed', 'in-queue', 'in-service'] },
    startAt: { $lt: endAt },
    endAt: { $gt: startAt }
  };

  if (excludeAppointmentId) {
    query._id = { $ne: excludeAppointmentId };
  }

  const conflict = await this.findOne(query);
  return !!conflict;
};

const Appointment = mongoose.model('Appointment', appointmentSchema);

module.exports = Appointment;
