import express from 'express';
import crypto from 'crypto';
import { Admin } from '../models/index.js';
import { authenticate, generateToken } from '../middleware/auth.js';
import multer from 'multer';
import { normalizeIndianPhone } from '../services/phone.util.js';
import { sendOtpForPhone, validateOtp, getOtpPublicConfig } from '../services/otp.service.js';
import { getFast2SmsConfigStatus } from '../services/fast2sms.js';
import {
  buildGoogleAuthUrl,
  createOAuthState,
  saveOAuthState,
  popOAuthState,
  exchangeGoogleCode,
  fetchGoogleProfile,
} from '../services/googleOAuth.js';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const router = express.Router();

// Configure multer for profile photo uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, path.join(__dirname, '../../uploads/profiles'));
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, 'profile-' + uniqueSuffix + path.extname(file.originalname));
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB
  fileFilter: (req, file, cb) => {
    const allowedTypes = /jpeg|jpg|png/;
    const extname = allowedTypes.test(path.extname(file.originalname).toLowerCase());
    const mimetype = allowedTypes.test(file.mimetype);
    
    if (extname && mimetype) {
      return cb(null, true);
    }
    cb(new Error('Only image files are allowed'));
  }
});

const frontendBase = () =>
  (process.env.FRONTEND_URL || 'http://localhost:3000').replace(/\/$/, '');

function setAuthCookie(res, token) {
  res.cookie('token', token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
}

/**
 * GET /api/auth/otp/config
 * Public OTP/SMS capability flags for the login UI.
 */
router.get('/auth/otp/config', (_req, res) => {
  return res.json({
    success: true,
    ...getOtpPublicConfig(),
  });
});

/**
 * GET /api/auth/otp/lookup
 * Returns whether this mobile is already registered (for showing signup fields).
 */
router.get('/auth/otp/lookup', async (req, res) => {
  try {
    const raw = req.query.phone;
    const norm = normalizeIndianPhone(String(raw || ''));
    if (!norm.ok) {
      return res.status(400).json({ success: false, message: norm.error });
    }
    const admin = await Admin.findByPhone(norm.phone10);
    return res.json({
      success: true,
      registered: Boolean(admin),
    });
  } catch (e) {
    console.error('OTP lookup error:', e);
    return res.status(500).json({ success: false, message: 'Lookup failed' });
  }
});

/**
 * POST /api/auth/otp/send
 */
router.post('/auth/otp/send', async (req, res) => {
  try {
    const norm = normalizeIndianPhone(String(req.body?.phone || ''));
    if (!norm.ok) {
      return res.status(400).json({ success: false, message: norm.error });
    }
    const existing = await Admin.findByPhone(norm.phone10);
    if (!existing) {
      return res.status(400).json({
        success: false,
        message:
          'This mobile number is not registered. Please contact your administrator.',
      });
    }
    if (!existing.enabled) {
      return res.status(401).json({
        success: false,
        message: 'Account is disabled',
      });
    }

    const result = await sendOtpForPhone(req.body?.phone);
    if (!result.success) {
      return res.status(400).json({
        success: false,
        message: result.message,
        retryAfterSec: result.retryAfterSec,
      });
    }
    return res.json({
      success: true,
      message: result.message,
      expiresInMinutes: result.expiresInMinutes,
    });
  } catch (e) {
    console.error('OTP send error:', e);
    return res.status(500).json({
      success: false,
      message: e.message || 'Could not send OTP',
    });
  }
});

/**
 * POST /api/auth/otp/verify
 * Existing mobile: phone + OTP. New user: also name, surname, email, password.
 */
router.post('/auth/otp/verify', async (req, res) => {
  try {
    const { phone, otp } = req.body || {};
    const norm = normalizeIndianPhone(String(phone || ''));
    if (!norm.ok) {
      return res.status(400).json({ success: false, message: norm.error });
    }
    if (!otp) {
      return res.status(400).json({ success: false, message: 'OTP is required' });
    }

    const { phone10 } = norm;
    if (!validateOtp(phone10, otp)) {
      return res.status(401).json({ success: false, message: 'Invalid or expired OTP' });
    }

    let admin = await Admin.findByPhone(phone10);
    if (admin) {
      if (!admin.enabled) {
        return res.status(401).json({ success: false, message: 'Account is disabled' });
      }
      await Admin.updateLastLogin(admin.id);
      const profile = await Admin.getProfile(admin.id);
      const token = generateToken(profile);
      setAuthCookie(res, token);
      return res.json({
        success: true,
        result: { ...profile, token },
        message: 'Login successful',
      });
    }

    return res.status(401).json({
      success: false,
      message:
        'This mobile number is not registered. Please contact your administrator.',
    });
  } catch (e) {
    console.error('OTP verify error:', e);
    if (e.code === 'ER_DUP_ENTRY') {
      return res.status(400).json({
        success: false,
        message: 'Phone or email is already registered',
      });
    }
    return res.status(500).json({ success: false, message: 'Verification failed' });
  }
});

/**
 * GET /api/auth/google
 */
router.get('/auth/google', (req, res) => {
  try {
    if (!process.env.GOOGLE_CLIENT_ID || !process.env.GOOGLE_REDIRECT_URI) {
      return res.status(503).json({
        success: false,
        message: 'Google sign-in is not configured',
      });
    }
    const state = createOAuthState();
    saveOAuthState(state);
    const url = buildGoogleAuthUrl(state);
    return res.redirect(url);
  } catch (e) {
    console.error('Google auth redirect error:', e);
    return res.status(500).json({ success: false, message: 'Google auth failed to start' });
  }
});

/**
 * GET /api/auth/google/callback
 */
router.get('/auth/google/callback', async (req, res) => {
  const base = frontendBase();

  try {
    const { code, state, error } = req.query;
    if (error) {
      return res.redirect(`${base}/login?oauth=error`);
    }
    if (!code || !state) {
      return res.redirect(`${base}/login?oauth=invalid`);
    }
    if (!popOAuthState(state)) {
      return res.redirect(`${base}/login?oauth=state`);
    }

    const accessToken = await exchangeGoogleCode(code);
    const g = await fetchGoogleProfile(accessToken);

    const googleId = g.id;
    const email = g.email;
    if (!email) {
      return res.redirect(`${base}/login?oauth=noemail`);
    }

    let admin = await Admin.findByGoogleId(googleId);
    if (!admin) {
      admin = await Admin.findByEmail(email);
      if (admin) {
        await Admin.updateById(admin.id, { google_id: String(googleId) });
        admin = await Admin.findById(admin.id);
      }
    }

    if (!admin) {
      const display = (g.name || 'User').trim();
      const parts = display.split(/\s+/);
      const firstName = parts[0] || 'Google';
      const lastName = parts.slice(1).join(' ') || 'User';
      const randomPass = crypto.randomBytes(32).toString('hex');

      admin = await Admin.create({
        name: firstName,
        surname: lastName,
        email,
        password: randomPass,
        google_id: String(googleId),
        role: 'employee',
        enabled: true,
        email_verified: true,
      });
    }

    if (!admin.enabled) {
      return res.redirect(`${base}/login?oauth=disabled`);
    }

    await Admin.updateLastLogin(admin.id);
    const profile = await Admin.getProfile(admin.id);
    const token = generateToken(profile);
    setAuthCookie(res, token);

    const tokenQ = encodeURIComponent(token);
    return res.redirect(`${base}/login?oauth=success&token=${tokenQ}`);
  } catch (e) {
    console.error('Google callback error:', e);
    return res.redirect(`${base}/login?oauth=error`);
  }
});

/**
 * POST /api/login
 * Login with email and password
 */
router.post('/login', async (req, res) => {
  try {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim() : '';
    const password = req.body?.password;

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: 'Email and password are required'
      });
    }

    // Find admin by email
    const admin = await Admin.findByEmail(email);
    
    if (!admin) {
      return res.status(401).json({
        success: false,
        message: 'Invalid credentials'
      });
    }

    // Check if enabled
    if (!admin.enabled) {
      return res.status(401).json({
        success: false,
        message: 'Account is disabled'
      });
    }

    // Verify password
    const isValid = await Admin.verifyPassword(password, admin.password);
    
    if (!isValid) {
      return res.status(401).json({
        success: false,
        message: 'Invalid credentials'
      });
    }

    // Update last login
    await Admin.updateLastLogin(admin.id);

    // Generate token
    const token = generateToken(admin);

    // Set cookie
    res.cookie('token', token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      maxAge: 7 * 24 * 60 * 60 * 1000 // 7 days
    });

    // Return success with admin info (without password)
    const { password: _, reset_token, email_token, ...safeAdmin } = admin;

    res.json({
      success: true,
      result: {
        ...safeAdmin,
        token
      },
      message: 'Login successful'
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({
      success: false,
      message: 'Login failed'
    });
  }
});

/**
 * POST /api/register
 * Register a new admin account
 */
router.post('/register', async (req, res) => {
  try {
    const { name, surname, password } = req.body;
    const email = typeof req.body?.email === 'string' ? req.body.email.trim() : '';

    if (!name || !surname || !email || !password) {
      return res.status(400).json({
        success: false,
        message: 'All fields are required'
      });
    }

    // Check if email already exists
    const existing = await Admin.findByEmail(email);
    if (existing) {
      return res.status(400).json({
        success: false,
        message: 'Email already registered'
      });
    }

    // Create admin
    const admin = await Admin.create({
      name,
      surname,
      email,
      password,
      role: 'employee',
      enabled: true,
      email_verified: false
    });

    // Generate verification token
    const emailToken = await Admin.generateEmailToken(admin.id);

    // TODO: Send verification email

    res.status(201).json({
      success: true,
      result: {
        id: admin.id,
        email: admin.email
      },
      message: 'Registration successful. Please verify your email.'
    });
  } catch (error) {
    console.error('Register error:', error);
    res.status(500).json({
      success: false,
      message: 'Registration failed'
    });
  }
});

/**
 * GET /api/verify/:userId/:emailToken
 * Verify email with token
 */
router.get('/verify/:userId/:emailToken', async (req, res) => {
  try {
    const { userId, emailToken } = req.params;

    const verified = await Admin.verifyEmail(parseInt(userId), emailToken);

    if (!verified) {
      return res.status(400).json({
        success: false,
        message: 'Invalid or expired verification link'
      });
    }

    // Get updated admin and generate token
    const admin = await Admin.getProfile(parseInt(userId));
    const token = generateToken(admin);

    res.cookie('token', token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      maxAge: 7 * 24 * 60 * 60 * 1000
    });

    res.json({
      success: true,
      result: {
        ...admin,
        token
      },
      message: 'Email verified successfully'
    });
  } catch (error) {
    console.error('Verify error:', error);
    res.status(500).json({
      success: false,
      message: 'Verification failed'
    });
  }
});

/**
 * POST /api/forgetpassword
 * Request password reset
 */
router.post('/forgetpassword', async (req, res) => {
  try {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim() : '';

    if (!email) {
      return res.status(400).json({
        success: false,
        message: 'Email is required'
      });
    }

    const result = await Admin.generateResetToken(email);

    // Always return success to prevent email enumeration
    res.json({
      success: true,
      message: 'If an account exists with that email, a reset link has been sent'
    });

    // TODO: Send reset email if result exists
  } catch (error) {
    console.error('Forget password error:', error);
    res.status(500).json({
      success: false,
      message: 'Request failed'
    });
  }
});

/**
 * POST /api/resetpassword
 * Reset password with token
 */
router.post('/resetpassword', async (req, res) => {
  try {
    const { token, password } = req.body;

    if (!token || !password) {
      return res.status(400).json({
        success: false,
        message: 'Token and new password are required'
      });
    }

    const admin = await Admin.resetPassword(token, password);

    if (!admin) {
      return res.status(400).json({
        success: false,
        message: 'Invalid or expired reset token'
      });
    }

    // Generate new auth token
    const authToken = generateToken(admin);

    res.cookie('token', authToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      maxAge: 7 * 24 * 60 * 60 * 1000
    });

    const profile = await Admin.getProfile(admin.id);

    res.json({
      success: true,
      result: {
        ...profile,
        token: authToken
      },
      message: 'Password reset successful'
    });
  } catch (error) {
    console.error('Reset password error:', error);
    res.status(500).json({
      success: false,
      message: 'Password reset failed'
    });
  }
});

/**
 * POST /api/logout
 * Logout current user
 */
router.post('/logout', authenticate, async (req, res) => {
  try {
    // Clear cookie
    res.clearCookie('token');

    res.json({
      success: true,
      message: 'Logout successful'
    });
  } catch (error) {
    console.error('Logout error:', error);
    res.status(500).json({
      success: false,
      message: 'Logout failed'
    });
  }
});

/**
 * PATCH /api/profile/update
 * Update current user's profile
 */
router.patch('/profile/update/', authenticate, upload.single('file'), async (req, res) => {
  try {
    const adminId = req.adminId;
    const updateData = { ...req.body };

    // Handle file upload
    if (req.file) {
      updateData.photo = '/uploads/profiles/' + req.file.filename;
    }

    // Remove fields that shouldn't be updated this way
    delete updateData.password;
    delete updateData.email;
    delete updateData.role;

    const updated = await Admin.updateById(adminId, updateData);
    const profile = await Admin.getProfile(adminId);

    res.json({
      success: true,
      result: profile,
      message: 'Profile updated successfully'
    });
  } catch (error) {
    console.error('Update profile error:', error);
    res.status(500).json({
      success: false,
      message: 'Update failed'
    });
  }
});

/**
 * GET /api/profile
 * Get current user's profile
 */
router.get('/profile', authenticate, async (req, res) => {
  try {
    const profile = await Admin.getProfile(req.adminId);

    res.json({
      success: true,
      result: profile
    });
  } catch (error) {
    console.error('Get profile error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get profile'
    });
  }
});

export default router;
