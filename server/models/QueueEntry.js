const mongoose = require('mongoose');

const queueEntrySchema = new mongoose.Schema(
  {
    salonId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Salon',
      required: [true, 'Salon reference (salonId) is required'],
      index: true
    },
    appointmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Appointment',
      default: null, // Nullable for direct walk-in customers
      index: true
    },
    customerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null, // Nullable for walk-ins without an account
      index: true
    },
    customerName: {
      type: String,
      required: [true, 'Customer name is required'],
      trim: true,
      maxlength: [100, 'Customer name cannot exceed 100 characters']
    },
    customerPhone: {
      type: String,
      trim: true,
      default: ''
    },
    serviceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Service',
      default: null
    },
    serviceName: {
      type: String,
      trim: true,
      default: 'General Grooming'
    },
    staffId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Staff',
      default: null,
      index: true
    },
    staffName: {
      type: String,
      trim: true,
      default: 'Any Available Specialist'
    },
    estimatedDurationMinutes: {
      type: Number,
      default: 30,
      min: [5, 'Duration must be at least 5 minutes']
    },
    tokenNumber: {
      type: String,
      required: [true, 'Token number is required (e.g. "Q-101")'],
      trim: true
    },
    queueDate: {
      type: String, // 'YYYY-MM-DD'
      required: [true, 'Queue operating date is required'],
      index: true
    },
    queueStatus: {
      type: String,
      enum: {
        values: ['waiting', 'called', 'in-progress', 'completed', 'cancelled', 'no-show'],
        message: '{VALUE} is not a valid queue status'
      },
      default: 'waiting',
      index: true
    },
    position: {
      type: Number,
      default: 1,
      min: [0, 'Queue position cannot be negative']
    },
    estimatedWaitMinutes: {
      type: Number,
      default: 0,
      min: [0, 'Estimated wait time cannot be negative']
    },
    isWalkIn: {
      type: Boolean,
      default: false
    },
    calledAt: {
      type: Date,
      default: null
    },
    startedAt: {
      type: Date,
      default: null
    },
    completedAt: {
      type: Date,
      default: null
    },
    notes: {
      type: String,
      trim: true,
      maxlength: [500, 'Notes cannot exceed 500 characters'],
      default: ''
    }
  },
  {
    timestamps: true
  }
);

// Indexes for real-time queue management, daily resets and fast queries
queueEntrySchema.index({ salonId: 1, queueDate: 1, queueStatus: 1, createdAt: 1 });
queueEntrySchema.index({ salonId: 1, queueDate: 1, tokenNumber: 1 }, { unique: true });
queueEntrySchema.index({ salonId: 1, queueDate: 1, position: 1 });
queueEntrySchema.index({ customerId: 1, queueStatus: 1 });

const QueueEntry = mongoose.model('QueueEntry', queueEntrySchema);

module.exports = QueueEntry;
