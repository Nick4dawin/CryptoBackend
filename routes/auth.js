const express = require('express');
const router = express.Router();
const User = require('../models/User');
const OTP = require('../models/OTP');
const { generateToken } = require('../middleware/auth');
const { validateSignup, validateLogin, validateOTP, validateOTPRequest } = require('../middleware/validation');
const whatsappService = require('../services/whatsappService');

/**
 * @route   POST /api/auth/request-otp
 * @desc    Request OTP for signup
 * @access  Public
 */
router.post('/request-otp', validateOTPRequest, async (req, res) => {
  try {
    const { phoneNumber, purpose = 'signup' } = req.body;

    // Check if user already exists for signup
    if (purpose === 'signup') {
      const existingUser = await User.findOne({ phoneNumber });
      if (existingUser) {
        return res.status(400).json({
          success: false,
          message: 'User already exists with this phone number'
        });
      }
    }

    // Generate and save OTP
    const otpDoc = await OTP.createOTP(phoneNumber, purpose);
    
    // Send OTP via WhatsApp
    const whatsappResult = await whatsappService.sendOTP(phoneNumber, otpDoc.otp, purpose);
    
    if (!whatsappResult.success) {
      // Delete the OTP if sending failed
      await OTP.findByIdAndDelete(otpDoc._id);
      
      return res.status(500).json({
        success: false,
        message: 'Failed to send OTP',
        error: whatsappResult.message
      });
    }

    res.status(200).json({
      success: true,
      message: 'OTP sent successfully to your WhatsApp',
      data: {
        phoneNumber,
        expiresIn: `${process.env.OTP_EXPIRY_MINUTES || 5} minutes`,
        messageId: whatsappResult.messageId
      }
    });

  } catch (error) {
    console.error('Request OTP error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: error.message
    });
  }
});

/**
 * @route   POST /api/auth/signup
 * @desc    Register new user with OTP verification
 * @access  Public
 */
router.post('/signup', validateSignup, async (req, res) => {
  try {
    const { phoneNumber, password, otp } = req.body;

    // Check if user already exists
    const existingUser = await User.findOne({ phoneNumber });
    if (existingUser) {
      return res.status(400).json({
        success: false,
        message: 'User already exists with this phone number'
      });
    }

    // Verify OTP
    const otpVerification = await OTP.verifyOTP(phoneNumber, otp, 'signup');
    if (!otpVerification.success) {
      return res.status(400).json({
        success: false,
        message: otpVerification.message
      });
    }

    // Create new user
    const user = new User({
      phoneNumber,
      password,
      isVerified: true
    });

    await user.save();

    // Generate JWT token
    const token = generateToken(user._id);

    // Remove password from response
    const userResponse = user.toObject();
    delete userResponse.password;

    res.status(201).json({
      success: true,
      message: 'User registered successfully',
      data: {
        user: userResponse,
        token
      }
    });

  } catch (error) {
    console.error('Signup error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: error.message
    });
  }
});

/**
 * @route   POST /api/auth/login
 * @desc    Login user
 * @access  Public
 */
router.post('/login', validateLogin, async (req, res) => {
  try {
    const { phoneNumber, password } = req.body;

    // Find user
    const user = await User.findOne({ phoneNumber });
    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Invalid phone number or password'
      });
    }

    // Check password
    const isPasswordValid = await user.comparePassword(password);
    if (!isPasswordValid) {
      return res.status(401).json({
        success: false,
        message: 'Invalid phone number or password'
      });
    }

    // Check if user is verified
    if (!user.isVerified) {
      return res.status(401).json({
        success: false,
        message: 'Account not verified. Please complete signup process.'
      });
    }

    // Generate JWT token
    const token = generateToken(user._id);

    // Remove password from response
    const userResponse = user.toObject();
    delete userResponse.password;

    res.status(200).json({
      success: true,
      message: 'Login successful',
      data: {
        user: userResponse,
        token
      }
    });

  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: error.message
    });
  }
});

/**
 * @route   POST /api/auth/verify-otp
 * @desc    Verify OTP for various purposes
 * @access  Public
 */
router.post('/verify-otp', validateOTP, async (req, res) => {
  try {
    const { phoneNumber, otp, purpose = 'signup' } = req.body;

    // Verify OTP
    const otpVerification = await OTP.verifyOTP(phoneNumber, otp, purpose);
    
    if (!otpVerification.success) {
      return res.status(400).json({
        success: false,
        message: otpVerification.message
      });
    }

    res.status(200).json({
      success: true,
      message: 'OTP verified successfully',
      data: {
        phoneNumber,
        purpose,
        verified: true
      }
    });

  } catch (error) {
    console.error('OTP verification error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: error.message
    });
  }
});

/**
 * @route   POST /api/auth/resend-otp
 * @desc    Resend OTP
 * @access  Public
 */
router.post('/resend-otp', validateOTPRequest, async (req, res) => {
  try {
    const { phoneNumber, purpose = 'signup' } = req.body;

    // Check rate limiting (optional - can be implemented with redis)
    const recentOTP = await OTP.findOne({
      phoneNumber,
      purpose,
      createdAt: { $gt: new Date(Date.now() - 60000) } // 1 minute ago
    });

    if (recentOTP) {
      return res.status(429).json({
        success: false,
        message: 'Please wait before requesting another OTP'
      });
    }

    // Generate and save new OTP
    const otpDoc = await OTP.createOTP(phoneNumber, purpose);
    
    // Send OTP via WhatsApp
    const whatsappResult = await whatsappService.sendOTP(phoneNumber, otpDoc.otp, purpose);
    
    if (!whatsappResult.success) {
      await OTP.findByIdAndDelete(otpDoc._id);
      
      return res.status(500).json({
        success: false,
        message: 'Failed to send OTP',
        error: whatsappResult.message
      });
    }

    res.status(200).json({
      success: true,
      message: 'OTP resent successfully to your WhatsApp',
      data: {
        phoneNumber,
        expiresIn: `${process.env.OTP_EXPIRY_MINUTES || 5} minutes`,
        messageId: whatsappResult.messageId
      }
    });

  } catch (error) {
    console.error('Resend OTP error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: error.message
    });
  }
});

module.exports = router;