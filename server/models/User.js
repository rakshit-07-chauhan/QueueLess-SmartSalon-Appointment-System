const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
      maxlength: [100, 'Name cannot exceed 100 characters']
    },
    email: {
      type: String,
      required: [
        function () {
          // Email is required for shopkeeper, staff, and admin, but optional for guest/customer
          return this.role && this.role !== 'customer';
        },
        'Email is required for salon owners, staff, and administrators.'
      ],
      unique: true,
      sparse: true, // Allows null/omitted emails for customers without unique index collision
      lowercase: true,
      trim: true,
      validate: {
        validator: function (v) {
          if (!v) return true; // Optional for customers
          return /^\w+([.-]?\w+)*@\w+([.-]?\w+)*(\.\w{2,})+$/.test(v);
        },
        message: 'Please provide a valid email address'
      }
    },
    phone: {
      type: String,
      required: [true, 'Phone number is required'],
      trim: true,
      match: [/^[0-9]{10}$/, 'Phone number must be a valid 10-digit number']
    },
    password: {
      type: String,
      required: [
        function () {
          return this.role && this.role !== 'customer';
        },
        'Password is required for salon owners, staff, and administrators.'
      ],
      minlength: [6, 'Password must be at least 6 characters long'],
      select: false // Excluded from query results by default
    },
    role: {
      type: String,
      enum: {
        values: ['customer', 'shopkeeper', 'staff', 'admin'],
        message: '{VALUE} is not a valid user role'
      },
      default: 'customer'
    },
    accountStatus: {
      type: String,
      enum: {
        values: ['active', 'suspended', 'pending'],
        message: '{VALUE} is not a valid account status'
      },
      default: 'active'
    }
  },
  {
    timestamps: true
  }
);

// Indexes
userSchema.index({ role: 1 });
userSchema.index({ phone: 1 });

// Pre-save hook: Enforce Single Super Admin restriction
userSchema.pre('save', async function () {
  if (this.isModified('role') && this.role === 'admin') {
    const existingAdmin = await this.constructor.findOne({
      role: 'admin',
      _id: { $ne: this._id }
    });
    if (existingAdmin) {
      throw new Error('Security Violation: Only a single Platform Administrator account is permitted in the entire system.');
    }
  }
});

// Pre-save hook: Hash password with bcryptjs before saving
userSchema.pre('save', async function () {
  if (!this.password || !this.isModified('password')) return;
  const salt = await bcrypt.genSalt(10);
  this.password = await bcrypt.hash(this.password, salt);
});

// Instance method: Verify candidate password against hashed password
userSchema.methods.comparePassword = async function (candidatePassword) {
  return await bcrypt.compare(candidatePassword, this.password);
};

// Safe JSON serialization: Never expose password hash in responses
userSchema.methods.toJSON = function () {
  const obj = this.toObject();
  delete obj.password;
  return obj;
};

const User = mongoose.model('User', userSchema);

module.exports = User;
