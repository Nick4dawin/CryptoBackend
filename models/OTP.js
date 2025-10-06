const mongoose = require('mongoose');

const otpSchema = new mongoose.Schema({
  phoneNumber: {
    type: String,
    required: [true, 'Phone number is required'],
    trim: true,
    match: [/^\+?[1-9]\d{1,14}$/, 'Please enter a valid phone number']
  },
  otp: {
    type: String,
    required: [true, 'OTP is required'],
    length: [6, 'OTP must be 6 digits']
  },
  purpose: {
    type: String,
    enum: ['signup', 'login', 'password_reset', 'transaction'],
    required: [true, 'OTP purpose is required']
  },
  isUsed: {
    type: Boolean,
    default: false
  },
  attempts: {
    type: Number,
    default: 0,
    max: [3, 'Maximum 3 attempts allowed']
  },
  expiresAt: {
    type: Date,
    required: true,
    index: { expireAfterSeconds: 0 }
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
}, {
  timestamps: true
});

// Index for efficient queries
otpSchema.index({ phoneNumber: 1, purpose: 1 });
otpSchema.index({ expiresAt: 1 });

// Generate random OTP
otpSchema.statics.generateOTP = function() {
  const otpLength = parseInt(process.env.OTP_LENGTH) || 6;
  return Math.floor(Math.pow(10, otpLength - 1) + Math.random() * (Math.pow(10, otpLength) - Math.pow(10, otpLength - 1) - 1)).toString();
};

// Create new OTP
otpSchema.statics.createOTP = async function(phoneNumber, purpose) {
  // Delete any existing OTPs for this phone number and purpose
  await this.deleteMany({ phoneNumber, purpose });
  
  const otp = this.generateOTP();
  const expiryMinutes = parseInt(process.env.OTP_EXPIRY_MINUTES) || 5;
  const expiresAt = new Date(Date.now() + expiryMinutes * 60 * 1000);
  
  const otpDoc = new this({
    phoneNumber,
    otp,
    purpose,
    expiresAt
  });
  
  return await otpDoc.save();
};

// Verify OTP
otpSchema.statics.verifyOTP = async function(phoneNumber, otp, purpose) {
  const otpDoc = await this.findOne({
    phoneNumber,
    otp,
    purpose,
    isUsed: false,
    expiresAt: { $gt: new Date() }
  });
  
  if (!otpDoc) {
    // Increment attempts for any existing OTP
    await this.updateOne(
      { phoneNumber, purpose, isUsed: false },
      { $inc: { attempts: 1 } }
    );
    return { success: false, message: 'Invalid or expired OTP' };
  }
  
  // Check attempts
  if (otpDoc.attempts >= 3) {
    return { success: false, message: 'Maximum attempts exceeded' };
  }
  
  // Mark as used
  otpDoc.isUsed = true;
  await otpDoc.save();
  
  return { success: true, message: 'OTP verified successfully' };
};

module.exports = mongoose.model('OTP', otpSchema);