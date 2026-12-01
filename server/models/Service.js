const mongoose = require('mongoose');

const serviceSchema = new mongoose.Schema(
  {
    salonId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Salon',
      required: [true, 'Salon reference (salonId) is required'],
      index: true
    },
    serviceName: {
      type: String,
      required: [true, 'Service name is required'],
      trim: true,
      maxlength: [100, 'Service name cannot exceed 100 characters']
    },
    description: {
      type: String,
      trim: true,
      maxlength: [500, 'Description cannot exceed 500 characters']
    },
    price: {
      type: Number,
      required: [true, 'Service price is required'],
      min: [0, 'Price cannot be negative']
    },
    durationMinutes: {
      type: Number,
      required: [true, 'Service duration in minutes is required'],
      min: [5, 'Duration must be at least 5 minutes'],
      max: [480, 'Duration cannot exceed 480 minutes (8 hours)']
    },
    image: {
      type: String,
      default: ''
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

// Compound indexes for fast salon catalogue filtering
serviceSchema.index({ salonId: 1, isActive: 1 });
serviceSchema.index({ salonId: 1, serviceName: 1 });

const Service = mongoose.model('Service', serviceSchema);

module.exports = Service;
