const express = require('express');
const router = express.Router();
const User = require('../models/User');
const Transaction = require('../models/Transaction');
const { authenticateToken } = require('../middleware/auth');
const { validateDeposit, validateWithdraw } = require('../middleware/validation');
const { v4: uuidv4 } = require('uuid');

/**
 * @route   GET /api/wallet/balance
 * @desc    Get user wallet balance
 * @access  Private
 */
router.get('/balance', authenticateToken, async (req, res) => {
  try {
    const user = await User.findById(req.user._id).select('walletBalance phoneNumber');
    
    res.status(200).json({
      success: true,
      message: 'Balance retrieved successfully',
      data: {
        balance: user.walletBalance,
        phoneNumber: user.phoneNumber,
        lastUpdated: user.updatedAt
      }
    });

  } catch (error) {
    console.error('Get balance error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: error.message
    });
  }
});

/**
 * @route   POST /api/wallet/deposit
 * @desc    Deposit money to wallet
 * @access  Private
 */
router.post('/deposit', authenticateToken, validateDeposit, async (req, res) => {
  try {
    const { amount, description = 'Wallet deposit' } = req.body;
    const userId = req.user._id;

    // Get current user balance
    const user = await User.findById(userId);
    const balanceBefore = user.walletBalance;

    // Create transaction record
    const transaction = new Transaction({
      userId,
      type: 'deposit',
      amount,
      description,
      balanceBefore,
      balanceAfter: balanceBefore + amount,
      status: 'completed', // In real app, this might be 'pending' initially
      metadata: {
        ipAddress: req.ip,
        userAgent: req.get('User-Agent')
      }
    });

    await transaction.save();

    // Update user balance
    await user.updateBalance(amount, 'add');

    // Get updated user data
    const updatedUser = await User.findById(userId).select('walletBalance');

    res.status(200).json({
      success: true,
      message: 'Deposit successful',
      data: {
        transaction: {
          id: transaction._id,
          transactionId: transaction.transactionId,
          type: transaction.type,
          amount: transaction.amount,
          description: transaction.description,
          status: transaction.status,
          balanceBefore: transaction.balanceBefore,
          balanceAfter: transaction.balanceAfter,
          createdAt: transaction.createdAt
        },
        newBalance: updatedUser.walletBalance
      }
    });

  } catch (error) {
    console.error('Deposit error:', error);
    res.status(500).json({
      success: false,
      message: 'Deposit failed',
      error: error.message
    });
  }
});

/**
 * @route   POST /api/wallet/withdraw
 * @desc    Withdraw money from wallet
 * @access  Private
 */
router.post('/withdraw', authenticateToken, validateWithdraw, async (req, res) => {
  try {
    const { amount, description = 'Wallet withdrawal' } = req.body;
    const userId = req.user._id;

    // Get current user balance
    const user = await User.findById(userId);
    const balanceBefore = user.walletBalance;

    // Check if user has sufficient balance
    if (balanceBefore < amount) {
      return res.status(400).json({
        success: false,
        message: 'Insufficient balance',
        data: {
          currentBalance: balanceBefore,
          requestedAmount: amount,
          shortfall: amount - balanceBefore
        }
      });
    }

    // Create transaction record
    const transaction = new Transaction({
      userId,
      type: 'withdraw',
      amount,
      description,
      balanceBefore,
      balanceAfter: balanceBefore - amount,
      status: 'completed', // In real app, this might be 'pending' initially
      metadata: {
        ipAddress: req.ip,
        userAgent: req.get('User-Agent')
      }
    });

    await transaction.save();

    // Update user balance
    await user.updateBalance(amount, 'subtract');

    // Get updated user data
    const updatedUser = await User.findById(userId).select('walletBalance');

    res.status(200).json({
      success: true,
      message: 'Withdrawal successful',
      data: {
        transaction: {
          id: transaction._id,
          transactionId: transaction.transactionId,
          type: transaction.type,
          amount: transaction.amount,
          description: transaction.description,
          status: transaction.status,
          balanceBefore: transaction.balanceBefore,
          balanceAfter: transaction.balanceAfter,
          createdAt: transaction.createdAt
        },
        newBalance: updatedUser.walletBalance
      }
    });

  } catch (error) {
    console.error('Withdrawal error:', error);
    
    if (error.message === 'Insufficient balance') {
      return res.status(400).json({
        success: false,
        message: error.message
      });
    }

    res.status(500).json({
      success: false,
      message: 'Withdrawal failed',
      error: error.message
    });
  }
});

/**
 * @route   GET /api/wallet/transactions
 * @desc    Get user transaction history
 * @access  Private
 */
router.get('/transactions', authenticateToken, async (req, res) => {
  try {
    const userId = req.user._id;
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const type = req.query.type; // 'deposit' or 'withdraw'
    const status = req.query.status; // 'pending', 'completed', 'failed', 'cancelled'
    const sortBy = req.query.sortBy || 'createdAt';
    const sortOrder = req.query.sortOrder === 'asc' ? 1 : -1;

    // Build query
    const query = { userId };
    
    if (type && ['deposit', 'withdraw'].includes(type)) {
      query.type = type;
    }
    
    if (status && ['pending', 'completed', 'failed', 'cancelled'].includes(status)) {
      query.status = status;
    }

    // Calculate skip value for pagination
    const skip = (page - 1) * limit;

    // Get transactions with pagination
    const transactions = await Transaction.find(query)
      .sort({ [sortBy]: sortOrder })
      .skip(skip)
      .limit(limit)
      .select('-metadata -__v');

    // Get total count for pagination
    const totalTransactions = await Transaction.countDocuments(query);
    const totalPages = Math.ceil(totalTransactions / limit);

    // Calculate summary statistics
    const summary = await Transaction.aggregate([
      { $match: query },
      {
        $group: {
          _id: '$type',
          totalAmount: { $sum: '$amount' },
          count: { $sum: 1 }
        }
      }
    ]);

    const summaryData = {
      totalDeposits: 0,
      totalWithdrawals: 0,
      depositCount: 0,
      withdrawalCount: 0
    };

    summary.forEach(item => {
      if (item._id === 'deposit') {
        summaryData.totalDeposits = item.totalAmount;
        summaryData.depositCount = item.count;
      } else if (item._id === 'withdraw') {
        summaryData.totalWithdrawals = item.totalAmount;
        summaryData.withdrawalCount = item.count;
      }
    });

    res.status(200).json({
      success: true,
      message: 'Transaction history retrieved successfully',
      data: {
        transactions,
        pagination: {
          currentPage: page,
          totalPages,
          totalTransactions,
          hasNextPage: page < totalPages,
          hasPrevPage: page > 1,
          limit
        },
        summary: summaryData,
        filters: {
          type,
          status,
          sortBy,
          sortOrder: sortOrder === 1 ? 'asc' : 'desc'
        }
      }
    });

  } catch (error) {
    console.error('Get transactions error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to retrieve transaction history',
      error: error.message
    });
  }
});

/**
 * @route   GET /api/wallet/transactions/:transactionId
 * @desc    Get specific transaction details
 * @access  Private
 */
router.get('/transactions/:transactionId', authenticateToken, async (req, res) => {
  try {
    const { transactionId } = req.params;
    const userId = req.user._id;

    const transaction = await Transaction.findOne({
      $or: [
        { _id: transactionId },
        { transactionId: transactionId }
      ],
      userId
    }).select('-__v');

    if (!transaction) {
      return res.status(404).json({
        success: false,
        message: 'Transaction not found'
      });
    }

    res.status(200).json({
      success: true,
      message: 'Transaction details retrieved successfully',
      data: {
        transaction
      }
    });

  } catch (error) {
    console.error('Get transaction details error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to retrieve transaction details',
      error: error.message
    });
  }
});

/**
 * @route   GET /api/wallet/stats
 * @desc    Get wallet statistics
 * @access  Private
 */
router.get('/stats', authenticateToken, async (req, res) => {
  try {
    const userId = req.user._id;
    const timeframe = req.query.timeframe || '30d'; // 7d, 30d, 90d, 1y

    // Calculate date range
    let startDate;
    switch (timeframe) {
      case '7d':
        startDate = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
        break;
      case '30d':
        startDate = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
        break;
      case '90d':
        startDate = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000);
        break;
      case '1y':
        startDate = new Date(Date.now() - 365 * 24 * 60 * 60 * 1000);
        break;
      default:
        startDate = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    }

    // Get current balance
    const user = await User.findById(userId).select('walletBalance createdAt');

    // Get transaction statistics
    const stats = await Transaction.aggregate([
      {
        $match: {
          userId: userId,
          createdAt: { $gte: startDate },
          status: 'completed'
        }
      },
      {
        $group: {
          _id: '$type',
          totalAmount: { $sum: '$amount' },
          count: { $sum: 1 },
          avgAmount: { $avg: '$amount' }
        }
      }
    ]);

    // Get recent transactions count
    const recentTransactions = await Transaction.countDocuments({
      userId,
      createdAt: { $gte: new Date(Date.now() - 24 * 60 * 60 * 1000) }
    });

    const statsData = {
      currentBalance: user.walletBalance,
      accountAge: Math.floor((Date.now() - user.createdAt) / (1000 * 60 * 60 * 24)),
      recentTransactions24h: recentTransactions,
      timeframe,
      deposits: {
        total: 0,
        count: 0,
        average: 0
      },
      withdrawals: {
        total: 0,
        count: 0,
        average: 0
      }
    };

    stats.forEach(stat => {
      if (stat._id === 'deposit') {
        statsData.deposits = {
          total: stat.totalAmount,
          count: stat.count,
          average: Math.round(stat.avgAmount * 100) / 100
        };
      } else if (stat._id === 'withdraw') {
        statsData.withdrawals = {
          total: stat.totalAmount,
          count: stat.count,
          average: Math.round(stat.avgAmount * 100) / 100
        };
      }
    });

    res.status(200).json({
      success: true,
      message: 'Wallet statistics retrieved successfully',
      data: statsData
    });

  } catch (error) {
    console.error('Get wallet stats error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to retrieve wallet statistics',
      error: error.message
    });
  }
});

module.exports = router;