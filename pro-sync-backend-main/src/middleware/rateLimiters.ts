// src/middleware/rateLimiters.ts
import rateLimit from 'express-rate-limit';
import { logger } from '../utils/logger';
import { Request, Response } from 'express';

// Strict rate limiter for authentication endpoints
// export const authRateLimit = rateLimit({
//   windowMs: 15 * 60 * 1000, // 15 minutes
//   max: 5, // 5 attempts per 15 minutes
//   message: {
//     error: 'Too many authentication attempts, please try again later',
//     retryAfter: Math.round(15 * 60) // seconds
//   },
//   standardHeaders: true,
//   legacyHeaders: false,
//   handler: (req: Request, res: Response) => {
//     logger.warn('Authentication rate limit exceeded', {
//       ip: req.ip,
//       userAgent: req.headers['user-agent'],
//       endpoint: req.originalUrl
//     });
//     res.status(429).json({
//       error: 'Too many authentication attempts, please try again later',
//       retryAfter: Math.round(15 * 60)
//     });
//   }
// });

export const authRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 20, // 20 attempts per user (increased for development)
  message: {
    error: "Too many authentication attempts, please try again later",
    retryAfter: Math.round(15 * 60),
  },
  standardHeaders: true,
  legacyHeaders: false,

  // Skip validation to avoid trust proxy errors in development
  validate: { trustProxy: false },

  // 🔑 Limit by email/username instead of IP
  keyGenerator: (req: Request) => {
    return (req.body?.email || req.body?.username || "unknown-user").toString();
  },

  handler: (req: Request, res: Response) => {
    logger.warn("Authentication rate limit exceeded", {
      attemptedUser: req.body?.email || req.body?.username,
      userAgent: req.headers["user-agent"],
      endpoint: req.originalUrl,
    });

    res.status(429).json({
      error: "Too many authentication attempts, please try again later",
      retryAfter: Math.round(15 * 60),
    });
  },
});

// Rate limiter for OTP requests
export const otpRateLimit = rateLimit({
  windowMs: 10 * 60 * 1000, // 10 minutes
  max: 3, // 3 OTP requests per 10 minutes
  message: {
    error: 'Too many OTP requests, please try again later',
    retryAfter: Math.round(10 * 60)
  },
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req: Request, res: Response) => {
    logger.warn('OTP rate limit exceeded', {
      ip: req.ip,
      userAgent: req.headers['user-agent'],
      phone: req.body?.phone || req.body?.email,
      endpoint: req.originalUrl
    });
    res.status(429).json({
      error: 'Too many OTP requests, please try again later',
      retryAfter: Math.round(10 * 60)
    });
  }
});

// Rate limiter for password reset
export const passwordResetRateLimit = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 3, // 3 password reset attempts per hour
  message: {
    error: 'Too many password reset attempts, please try again later',
    retryAfter: Math.round(60 * 60)
  },
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req: Request, res: Response) => {
    logger.warn('Password reset rate limit exceeded', {
      ip: req.ip,
      userAgent: req.headers['user-agent'],
      email: req.body?.email,
      endpoint: req.originalUrl
    });
    res.status(429).json({
      error: 'Too many password reset attempts, please try again later',
      retryAfter: Math.round(60 * 60)
    });
  }
});

// Moderate rate limiter for API endpoints
export const apiRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100, // 100 requests per 15 minutes for general API
  message: {
    error: 'Too many API requests, please try again later',
    retryAfter: Math.round(15 * 60)
  },
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req: Request, res: Response) => {
    logger.warn('API rate limit exceeded', {
      ip: req.ip,
      userAgent: req.headers['user-agent'],
      endpoint: req.originalUrl
    });
    res.status(429).json({
      error: 'Too many API requests, please try again later',
      retryAfter: Math.round(15 * 60)
    });
  }
});

// Strict rate limiter for admin endpoints
export const adminRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 20, // 20 requests per 15 minutes for admin endpoints
  message: {
    error: 'Too many admin requests, please try again later',
    retryAfter: Math.round(15 * 60)
  },
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req: Request, res: Response) => {
    logger.warn('Admin rate limit exceeded', {
      ip: req.ip,
      userAgent: req.headers['user-agent'],
      userId: req.body?.id,
      endpoint: req.originalUrl
    });
    res.status(429).json({
      error: 'Too many admin requests, please try again later',
      retryAfter: Math.round(15 * 60)
    });
  }
});

// Rate limiter for file uploads
export const uploadRateLimit = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 10, // 10 uploads per hour
  message: {
    error: 'Too many upload attempts, please try again later',
    retryAfter: Math.round(60 * 60)
  },
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req: Request, res: Response) => {
    logger.warn('Upload rate limit exceeded', {
      ip: req.ip,
      userAgent: req.headers['user-agent'],
      userId: req.body?.id,
      endpoint: req.originalUrl
    });
    res.status(429).json({
      error: 'Too many upload attempts, please try again later',
      retryAfter: Math.round(60 * 60)
    });
  }
});
