const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema({
  companyName: {
    type: String,
    required: [true, 'Company name is required'],
    trim: true,
    minlength: 2,
    maxlength: 100
  },
  email: {
    type: String,
    required: [true, 'Email is required'],
    unique: true,
    lowercase: true,
    trim: true,
    match: [/^\S+@\S+\.\S+$/, 'Please provide a valid email']
  },
  password: {
    type: String,
    required: [true, 'Password is required'],
    minlength: 6,
    select: false
  },
 customerSegment: {
  type: String,
  enum: [
    'health',
    'home',
    'technology',
    'food',
    'fashion',
    'education',
    'entertainment',
    'finance',
    'travel',
    'e-commerce',
    'b2b',
    'real-estate',
    'general'
  ],
  default: 'general'
},
  // Admin support (additive). Existing documents without this field are treated as 'user'.
  role: {
    type: String,
    enum: ['user', 'admin'],
    default: 'user',
    index: true
  },
  // Activity tracking (additive, populated from the time admin tracking was deployed)
  lastLoginAt: {
    type: Date,
    default: null
  },
  lastActivityAt: {
    type: Date,
    default: null
  },
  // Email OTP (2FA) fields. Hash only is stored, never the plain code.
  // select: false keeps these out of normal queries/API responses by default.
  otpCode: {
    type: String,
    default: undefined,
    select: false
  },
  otpExpiresAt: {
    type: Date,
    default: undefined,
    select: false
  },
  otpAttempts: {
    type: Number,
    default: 0,
    select: false
  },
  // Password reset fields
passwordResetToken: {
  type: String,
  default: undefined,
  select: false
},
passwordResetExpires: {
  type: Date,
  default: undefined,
  select: false
},
  createdAt: {
    type: Date,
    default: Date.now
  }
});

userSchema.pre('save', async function(next) {
  if (!this.isModified('password')) return next();
  const salt = await bcrypt.genSalt(12);
  this.password = await bcrypt.hash(this.password, salt);
  next();
});

userSchema.methods.comparePassword = async function(candidatePassword) {
  return await bcrypt.compare(candidatePassword, this.password);
};

userSchema.methods.toJSON = function() {
  const obj = this.toObject();

  delete obj.password;
  delete obj.otpCode;
  delete obj.otpExpiresAt;
  delete obj.otpAttempts;
  delete obj.passwordResetToken;
  delete obj.passwordResetExpires;

  return obj;
};

module.exports = mongoose.model('User', userSchema);