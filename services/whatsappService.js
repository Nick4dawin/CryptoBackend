const axios = require('axios');
require('dotenv').config();

class WhatsAppService {
  constructor() {
    this.apiUrl = process.env.WHATSAPP_API_URL;
    this.accessToken = process.env.WHATSAPP_ACCESS_TOKEN;
    
    if (!this.apiUrl || !this.accessToken) {
      console.warn('WhatsApp API credentials not configured. OTP sending will be simulated.');
    }
  }

  /**
   * Send OTP via WhatsApp
   * @param {string} phoneNumber - Recipient phone number
   * @param {string} otp - OTP code to send
   * @param {string} purpose - Purpose of OTP (signup, login, etc.)
   * @returns {Promise<Object>} - Result of sending OTP
   */
  async sendOTP(phoneNumber, otp, purpose = 'verification') {
    try {
      // Format phone number (remove + if present and ensure it starts with country code)
      const formattedPhone = phoneNumber.replace(/^\+/, '');
      
      const message = this.generateOTPMessage(otp, purpose);
      
      // If credentials are not configured, simulate sending
      if (!this.apiUrl || !this.accessToken) {
        console.log(`[SIMULATED] WhatsApp OTP sent to ${phoneNumber}: ${otp}`);
        return {
          success: true,
          messageId: `sim_${Date.now()}`,
          message: 'OTP sent successfully (simulated)'
        };
      }

      const payload = {
        messaging_product: 'whatsapp',
        to: formattedPhone,
        type: 'text',
        text: {
          body: message
        }
      };

      const response = await axios.post(this.apiUrl, payload, {
        headers: {
          'Authorization': `Bearer ${this.accessToken}`,
          'Content-Type': 'application/json'
        },
        timeout: 10000 // 10 seconds timeout
      });

      if (response.data && response.data.messages && response.data.messages[0]) {
        return {
          success: true,
          messageId: response.data.messages[0].id,
          message: 'OTP sent successfully via WhatsApp'
        };
      } else {
        throw new Error('Invalid response from WhatsApp API');
      }

    } catch (error) {
      console.error('WhatsApp OTP sending failed:', error.message);
      
      // Return error details
      return {
        success: false,
        error: error.message,
        message: 'Failed to send OTP via WhatsApp'
      };
    }
  }

  /**
   * Generate OTP message based on purpose
   * @param {string} otp - OTP code
   * @param {string} purpose - Purpose of OTP
   * @returns {string} - Formatted message
   */
  generateOTPMessage(otp, purpose) {
    const expiryMinutes = process.env.OTP_EXPIRY_MINUTES || 5;
    
    const messages = {
      signup: `Welcome to CryptoWallet! Your verification code is: *${otp}*\n\nThis code will expire in ${expiryMinutes} minutes. Do not share this code with anyone.`,
      login: `Your CryptoWallet login verification code is: *${otp}*\n\nThis code will expire in ${expiryMinutes} minutes. Do not share this code with anyone.`,
      password_reset: `Your CryptoWallet password reset code is: *${otp}*\n\nThis code will expire in ${expiryMinutes} minutes. Do not share this code with anyone.`,
      transaction: `Your CryptoWallet transaction verification code is: *${otp}*\n\nThis code will expire in ${expiryMinutes} minutes. Do not share this code with anyone.`,
      default: `Your CryptoWallet verification code is: *${otp}*\n\nThis code will expire in ${expiryMinutes} minutes. Do not share this code with anyone.`
    };

    return messages[purpose] || messages.default;
  }

  /**
   * Send custom message via WhatsApp
   * @param {string} phoneNumber - Recipient phone number
   * @param {string} message - Message to send
   * @returns {Promise<Object>} - Result of sending message
   */
  async sendMessage(phoneNumber, message) {
    try {
      const formattedPhone = phoneNumber.replace(/^\+/, '');
      
      if (!this.apiUrl || !this.accessToken) {
        console.log(`[SIMULATED] WhatsApp message sent to ${phoneNumber}: ${message}`);
        return {
          success: true,
          messageId: `sim_${Date.now()}`,
          message: 'Message sent successfully (simulated)'
        };
      }

      const payload = {
        messaging_product: 'whatsapp',
        to: formattedPhone,
        type: 'text',
        text: {
          body: message
        }
      };

      const response = await axios.post(this.apiUrl, payload, {
        headers: {
          'Authorization': `Bearer ${this.accessToken}`,
          'Content-Type': 'application/json'
        },
        timeout: 10000
      });

      if (response.data && response.data.messages && response.data.messages[0]) {
        return {
          success: true,
          messageId: response.data.messages[0].id,
          message: 'Message sent successfully via WhatsApp'
        };
      } else {
        throw new Error('Invalid response from WhatsApp API');
      }

    } catch (error) {
      console.error('WhatsApp message sending failed:', error.message);
      return {
        success: false,
        error: error.message,
        message: 'Failed to send message via WhatsApp'
      };
    }
  }
}

module.exports = new WhatsAppService();