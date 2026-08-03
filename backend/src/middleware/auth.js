import jwt from 'jsonwebtoken';
import { Admin } from '../models/index.js';
import { isDbConnectionError, isPoolExhaustedError } from '../config/database.js';

/**
 * Authentication middleware
 * Verifies JWT token and attaches admin to request
 */
export const authenticate = async (req, res, next) => {
  try {
    // Get token from header or cookie
    let token = req.headers.authorization?.replace('Bearer ', '');
    
    if (!token) {
      token = req.cookies?.token;
    }

    if (!token) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required'
      });
    }

    // Verify token
    const decoded = jwt.verify(token, process.env.JWT_SECRET || 'your-secret-key');
    
    // Get admin from database
    const admin = await Admin.getProfile(decoded.id);
    
    if (!admin) {
      return res.status(401).json({
        success: false,
        message: 'Admin not found'
      });
    }

    if (!admin.enabled) {
      return res.status(401).json({
        success: false,
        message: 'Account is disabled'
      });
    }

    // Attach admin to request
    req.admin = admin;
    req.adminId = admin.id;
    
    next();
  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      return res.status(401).json({
        success: false,
        message: 'Token expired'
      });
    }
    
    if (error.name === 'JsonWebTokenError') {
      return res.status(401).json({
        success: false,
        message: 'Invalid token'
      });
    }

    console.error('Auth middleware error:', error);

    if (isPoolExhaustedError(error)) {
      return res.status(503).json({
        success: false,
        message:
          'Database connection limit reached. Stop extra backend servers, wait 30 seconds, then retry. Run: npm run db:cleanup',
        retryable: true,
      });
    }

    if (isDbConnectionError(error)) {
      return res.status(503).json({
        success: false,
        message: 'Database is temporarily unavailable. Please retry in a moment.',
        retryable: true,
      });
    }

    return res.status(500).json({
      success: false,
      message: 'Authentication error'
    });
  }
};

/**
 * Role-based authorization middleware
 * @param {string[]} roles - Allowed roles
 */
export const authorize = (...roles) => {
  return (req, res, next) => {
    if (!req.admin) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required'
      });
    }

    if (!roles.includes(req.admin.role)) {
      return res.status(403).json({
        success: false,
        message: 'Insufficient permissions'
      });
    }

    next();
  };
};

/**
 * Optional authentication - doesn't fail if no token
 */
export const optionalAuth = async (req, res, next) => {
  try {
    let token = req.headers.authorization?.replace('Bearer ', '');
    
    if (!token) {
      token = req.cookies?.token;
    }

    if (token) {
      const decoded = jwt.verify(token, process.env.JWT_SECRET || 'your-secret-key');
      const admin = await Admin.getProfile(decoded.id);
      
      if (admin && admin.enabled) {
        req.admin = admin;
        req.adminId = admin.id;
      }
    }
    
    next();
  } catch (error) {
    // Ignore errors and continue without auth
    next();
  }
};

/**
 * Generate JWT token
 */
export const generateToken = (admin) => {
  return jwt.sign(
    { 
      id: admin.id, 
      email: admin.email,
      role: admin.role 
    },
    process.env.JWT_SECRET || 'your-secret-key',
    { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
  );
};

export default authenticate;
