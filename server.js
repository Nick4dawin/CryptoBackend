const express = require('express');
const connectDB = require('./config/database');
const { 
  generalLimiter, 
  authLimiter, 
  otpLimiter, 
  transactionLimiter,
  corsOptions,
  helmetConfig,
  requestLogger,
  securityErrorHandler,
  requestSizeLimiter,
  helmet,
  cors
} = require('./middleware/security');

// Load environment variables
require('dotenv').config();

// Create Express app
const app = express();

// Connect to MongoDB
connectDB();

// Trust proxy (important for rate limiting and IP detection)
app.set('trust proxy', 1);

// Security middleware
app.use(helmet(helmetConfig));
app.use(cors(corsOptions));
app.use(requestSizeLimiter);

// Request logging
if (process.env.NODE_ENV !== 'production') {
  app.use(requestLogger);
}

// Body parsing middleware
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// General rate limiting
app.use(generalLimiter);

// Health check endpoint
app.get('/health', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'Server is running',
    timestamp: new Date().toISOString(),
    environment: process.env.NODE_ENV || 'development'
  });
});

// API Routes with specific rate limiting
app.use('/api/auth/request-otp', otpLimiter);
app.use('/api/auth/resend-otp', otpLimiter);
app.use('/api/auth', authLimiter);
app.use('/api/wallet', transactionLimiter);

// Import and use routes
const authRoutes = require('./routes/auth');
const walletRoutes = require('./routes/wallet');

app.use('/api/auth', authRoutes);
app.use('/api/wallet', walletRoutes);

// API documentation endpoint
app.get('/api', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'CryptoWallet API v1.0',
    documentation: {
      baseUrl: `${req.protocol}://${req.get('host')}/api`,
      endpoints: {
        authentication: {
          'POST /auth/request-otp': 'Request OTP for signup',
          'POST /auth/signup': 'Register new user with OTP verification',
          'POST /auth/login': 'Login user',
          'POST /auth/verify-otp': 'Verify OTP',
          'POST /auth/resend-otp': 'Resend OTP'
        },
        wallet: {
          'GET /wallet/balance': 'Get wallet balance (requires auth)',
          'POST /wallet/deposit': 'Deposit money (requires auth)',
          'POST /wallet/withdraw': 'Withdraw money (requires auth)',
          'GET /wallet/transactions': 'Get transaction history (requires auth)',
          'GET /wallet/transactions/:id': 'Get specific transaction (requires auth)',
          'GET /wallet/stats': 'Get wallet statistics (requires auth)'
        }
      },
      authentication: 'Include Bearer token in Authorization header for protected routes',
      rateLimit: {
        general: '100 requests per 15 minutes',
        auth: '5 requests per 15 minutes',
        otp: '3 requests per minute',
        transactions: '10 requests per minute'
      }
    }
  });
});

// 404 handler
app.use('*', (req, res) => {
  res.status(404).json({
    success: false,
    message: 'Route not found',
    path: req.originalUrl,
    method: req.method
  });
});

// Security error handler
app.use(securityErrorHandler);

// Global error handler
app.use((err, req, res, next) => {
  console.error('Global error handler:', err);

  // Mongoose validation error
  if (err.name === 'ValidationError') {
    const errors = Object.values(err.errors).map(e => ({
      field: e.path,
      message: e.message
    }));
    
    return res.status(400).json({
      success: false,
      message: 'Validation error',
      errors
    });
  }

  // Mongoose duplicate key error
  if (err.code === 11000) {
    const field = Object.keys(err.keyValue)[0];
    return res.status(400).json({
      success: false,
      message: `${field} already exists`,
      field
    });
  }

  // JWT errors
  if (err.name === 'JsonWebTokenError') {
    return res.status(401).json({
      success: false,
      message: 'Invalid token'
    });
  }

  if (err.name === 'TokenExpiredError') {
    return res.status(401).json({
      success: false,
      message: 'Token expired'
    });
  }

  // Default error
  res.status(err.status || 500).json({
    success: false,
    message: err.message || 'Internal server error',
    ...(process.env.NODE_ENV !== 'production' && { stack: err.stack })
  });
});

// Start server
const PORT = process.env.PORT || 3000;

const server = app.listen(PORT, () => {
  console.log(`
🚀 CryptoWallet Backend Server Started
📍 Environment: ${process.env.NODE_ENV || 'development'}
🌐 Server running on port ${PORT}
📊 Health check: http://localhost:${PORT}/health
📚 API docs: http://localhost:${PORT}/api
🔒 Security: Rate limiting, CORS, Helmet enabled
📱 WhatsApp OTP: ${process.env.WHATSAPP_ACCESS_TOKEN ? 'Configured' : 'Simulated'}
💾 Database: ${process.env.MONGODB_URI ? 'Connected' : 'Not configured'}
  `);
});

// Graceful shutdown
process.on('SIGTERM', () => {
  console.log('SIGTERM received. Shutting down gracefully...');
  server.close(() => {
    console.log('Process terminated');
    process.exit(0);
  });
});

process.on('SIGINT', () => {
  console.log('SIGINT received. Shutting down gracefully...');
  server.close(() => {
    console.log('Process terminated');
    process.exit(0);
  });
});

// Handle unhandled promise rejections
process.on('unhandledRejection', (err, promise) => {
  console.error('Unhandled Promise Rejection:', err);
  server.close(() => {
    process.exit(1);
  });
});

// Handle uncaught exceptions
process.on('uncaughtException', (err) => {
  console.error('Uncaught Exception:', err);
  process.exit(1);
});

module.exports = app;