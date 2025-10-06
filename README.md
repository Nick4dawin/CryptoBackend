# CryptoWallet Backend API

A secure Node.js backend for a crypto wallet application with WhatsApp OTP authentication, wallet management, and transaction tracking.

## Features

- 📱 **WhatsApp OTP Authentication** - Secure signup and login with OTP sent via WhatsApp
- 💰 **Wallet Management** - Deposit, withdraw, and balance tracking
- 📊 **Transaction History** - Complete transaction tracking with filtering and pagination
- 🔒 **Security** - Rate limiting, JWT authentication, input validation, and security headers
- 🚀 **Production Ready** - Error handling, logging, and graceful shutdown

## Tech Stack

- **Runtime**: Node.js
- **Framework**: Express.js
- **Database**: MongoDB with Mongoose
- **Authentication**: JWT + WhatsApp OTP
- **Security**: Helmet, CORS, Rate Limiting
- **Validation**: Express Validator

## Quick Start

### Prerequisites

- Node.js (v14 or higher)
- MongoDB (local or cloud)
- WhatsApp Business API credentials (optional for development)

### Installation

1. **Clone and install dependencies**
   ```bash
   cd CryptoBackend
   npm install
   ```

2. **Configure environment variables**
   ```bash
   cp .env.example .env
   # Edit .env with your configuration
   ```

3. **Start the server**
   ```bash
   # Development
   npm run dev
   
   # Production
   npm start
   ```

## Environment Configuration

Create a `.env` file with the following variables:

```env
# Server Configuration
PORT=3000
NODE_ENV=development

# MongoDB Configuration
MONGODB_URI=mongodb://localhost:27017/crypto_wallet

# JWT Configuration
JWT_SECRET=your_super_secret_jwt_key_here
JWT_EXPIRE=7d

# WhatsApp API Configuration
WHATSAPP_API_URL=https://graph.facebook.com/v18.0/YOUR_PHONE_NUMBER_ID/messages
WHATSAPP_ACCESS_TOKEN=your_whatsapp_access_token_here

# OTP Configuration
OTP_EXPIRY_MINUTES=5
OTP_LENGTH=6

# Security
BCRYPT_SALT_ROUNDS=12
RATE_LIMIT_WINDOW_MS=900000
RATE_LIMIT_MAX_REQUESTS=100
```

## API Documentation

### Base URL
```
http://localhost:3000/api
```

### Authentication

All protected routes require a Bearer token in the Authorization header:
```
Authorization: Bearer <your_jwt_token>
```

### Rate Limits

- **General**: 100 requests per 15 minutes
- **Authentication**: 5 requests per 15 minutes
- **OTP**: 3 requests per minute
- **Transactions**: 10 requests per minute

## API Endpoints

### Authentication Routes

#### Request OTP
```http
POST /api/auth/request-otp
Content-Type: application/json

{
  "phoneNumber": "+1234567890",
  "purpose": "signup"
}
```

#### User Signup
```http
POST /api/auth/signup
Content-Type: application/json

{
  "phoneNumber": "+1234567890",
  "password": "SecurePass123",
  "otp": "123456"
}
```

#### User Login
```http
POST /api/auth/login
Content-Type: application/json

{
  "phoneNumber": "+1234567890",
  "password": "SecurePass123"
}
```

#### Verify OTP
```http
POST /api/auth/verify-otp
Content-Type: application/json

{
  "phoneNumber": "+1234567890",
  "otp": "123456",
  "purpose": "signup"
}
```

### Wallet Routes (Protected)

#### Get Balance
```http
GET /api/wallet/balance
Authorization: Bearer <token>
```

#### Deposit Money
```http
POST /api/wallet/deposit
Authorization: Bearer <token>
Content-Type: application/json

{
  "amount": 100.50,
  "description": "Wallet deposit"
}
```

#### Withdraw Money
```http
POST /api/wallet/withdraw
Authorization: Bearer <token>
Content-Type: application/json

{
  "amount": 50.25,
  "description": "ATM withdrawal"
}
```

#### Get Transaction History
```http
GET /api/wallet/transactions?page=1&limit=10&type=deposit&status=completed
Authorization: Bearer <token>
```

Query Parameters:
- `page` (optional): Page number (default: 1)
- `limit` (optional): Items per page (default: 10, max: 100)
- `type` (optional): Filter by transaction type (`deposit` or `withdraw`)
- `status` (optional): Filter by status (`pending`, `completed`, `failed`, `cancelled`)
- `sortBy` (optional): Sort field (default: `createdAt`)
- `sortOrder` (optional): Sort order (`asc` or `desc`, default: `desc`)

#### Get Transaction Details
```http
GET /api/wallet/transactions/:transactionId
Authorization: Bearer <token>
```

#### Get Wallet Statistics
```http
GET /api/wallet/stats?timeframe=30d
Authorization: Bearer <token>
```

Query Parameters:
- `timeframe` (optional): Time period (`7d`, `30d`, `90d`, `1y`, default: `30d`)

## Response Format

### Success Response
```json
{
  "success": true,
  "message": "Operation successful",
  "data": {
    // Response data
  }
}
```

### Error Response
```json
{
  "success": false,
  "message": "Error description",
  "errors": [
    {
      "field": "fieldName",
      "message": "Validation error message"
    }
  ]
}
```

## WhatsApp Integration

### Setup WhatsApp Business API

1. **Create a Meta Developer Account**
   - Go to [Meta for Developers](https://developers.facebook.com/)
   - Create a new app and select "Business"

2. **Configure WhatsApp Business API**
   - Add WhatsApp product to your app
   - Get your Phone Number ID and Access Token
   - Configure webhook for message status updates

3. **Update Environment Variables**
   ```env
   WHATSAPP_API_URL=https://graph.facebook.com/v18.0/YOUR_PHONE_NUMBER_ID/messages
   WHATSAPP_ACCESS_TOKEN=your_access_token_here
   ```

### Development Mode

If WhatsApp credentials are not configured, the system will run in simulation mode and log OTPs to the console instead of sending them via WhatsApp.

## Database Schema

### User Model
```javascript
{
  phoneNumber: String (unique),
  password: String (hashed),
  isVerified: Boolean,
  walletBalance: Number,
  createdAt: Date,
  updatedAt: Date
}
```

### Transaction Model
```javascript
{
  userId: ObjectId,
  type: String ('deposit' | 'withdraw'),
  amount: Number,
  status: String ('pending' | 'completed' | 'failed' | 'cancelled'),
  description: String,
  transactionId: String (unique),
  balanceBefore: Number,
  balanceAfter: Number,
  metadata: Object,
  createdAt: Date,
  completedAt: Date
}
```

### OTP Model
```javascript
{
  phoneNumber: String,
  otp: String,
  purpose: String ('signup' | 'login' | 'password_reset' | 'transaction'),
  isUsed: Boolean,
  attempts: Number,
  expiresAt: Date,
  createdAt: Date
}
```

## Security Features

- **Password Hashing**: bcrypt with configurable salt rounds
- **JWT Authentication**: Secure token-based authentication
- **Rate Limiting**: Multiple rate limiters for different endpoints
- **Input Validation**: Comprehensive request validation
- **Security Headers**: Helmet.js for security headers
- **CORS**: Configurable cross-origin resource sharing
- **Request Size Limiting**: Protection against large payloads
- **Error Handling**: Secure error responses without sensitive data leakage

## Error Codes

| Status Code | Description |
|-------------|-------------|
| 200 | Success |
| 201 | Created |
| 400 | Bad Request / Validation Error |
| 401 | Unauthorized |
| 403 | Forbidden |
| 404 | Not Found |
| 413 | Request Entity Too Large |
| 429 | Too Many Requests |
| 500 | Internal Server Error |

## Development

### Project Structure
```
CryptoBackend/
├── config/
│   └── database.js          # MongoDB connection
├── middleware/
│   ├── auth.js              # JWT authentication
│   ├── security.js          # Security middleware
│   └── validation.js        # Request validation
├── models/
│   ├── User.js              # User model
│   ├── Transaction.js       # Transaction model
│   └── OTP.js               # OTP model
├── routes/
│   ├── auth.js              # Authentication routes
│   └── wallet.js            # Wallet routes
├── services/
│   └── whatsappService.js   # WhatsApp integration
├── .env                     # Environment variables
├── .gitignore              # Git ignore rules
├── package.json            # Dependencies
├── README.md               # Documentation
└── server.js               # Main server file
```

### Scripts
```bash
npm start          # Start production server
npm run dev        # Start development server with nodemon
```

## Production Deployment

1. **Environment Setup**
   - Set `NODE_ENV=production`
   - Use strong JWT secrets
   - Configure proper MongoDB URI
   - Set up WhatsApp Business API

2. **Security Checklist**
   - Enable HTTPS
   - Configure proper CORS origins
   - Set up IP whitelisting if needed
   - Monitor rate limits
   - Set up logging and monitoring

3. **Database**
   - Use MongoDB Atlas or properly secured MongoDB instance
   - Set up database backups
   - Configure connection pooling

## Support

For issues and questions:
1. Check the API documentation above
2. Review error messages and status codes
3. Check server logs for detailed error information
4. Ensure all environment variables are properly configured

## License

This project is licensed under the ISC License.