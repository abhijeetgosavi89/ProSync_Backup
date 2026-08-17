// src/middleware/userTracking.ts
import { Request, Response, NextFunction } from 'express';
import UserSession from '../models/UserSession/UserSession';
import { logger } from '../utils/logger';
import * as geoip from 'geoip-lite';

type AuthenticatedRequest = Request & {
  user?: {
    id: string;
    [key: string]: any;
  };
};

const trackUserActivity = async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
  if (req.user) {
    const clientIP = (req.headers['x-forwarded-for'] as string)?.split(',')[0] || req.ip || 'unknown';
    const geo = geoip.lookup(clientIP);

    try {
      // Log user activity
      logger.info('User Activity', {
        userId: req.user.id,
        action: `${req.method} ${req.path}`,
        ip: clientIP,
        userAgent: req.headers['user-agent'],
        location: geo ? {
          country: geo.country,
          city: geo.city,
          timezone: geo.timezone
        } : null,
        timestamp: new Date().toISOString()
      });

      // Update or create session
      await UserSession.findOneAndUpdate(
        { userId: req.user.id, isActive: true },
        {
          ipAddress: clientIP,
          userAgent: req.headers['user-agent'],
          location: geo ? {
            country: geo.country,
            city: geo.city,
            timezone: geo.timezone
          } : undefined
        },
        { upsert: true, new: true }
      );
    } catch (error) {
      logger.error('Error tracking user activity', {
        error: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  }
  next();
};

export default trackUserActivity;
