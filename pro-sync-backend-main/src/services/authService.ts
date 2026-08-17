import jwt from 'jsonwebtoken';
import { Request, Response, NextFunction } from 'express';

interface TokenPayload {
  userId: string;
  email: string;
  firstName?: string;
  lastName?: string;
  userRole?: string;
}

/**
 * Generate JWT token with user info for audit logging
 * ✅ FIXED: Now includes firstName, lastName, userRole for proper audit attribution
 */
export const generateToken = (
  userId: string,
  email: string,
  firstName?: string,
  lastName?: string,
  userRole?: string
) => {
  const payload: TokenPayload = { userId, email, firstName, lastName, userRole };
  return jwt.sign(payload, process.env.JWT_SECRET!, { expiresIn: '9h' });
};

/**
 * Verify JWT token and populate req.user with full user info
 * ✅ FIXED: Maps decoded token to include both _id and userId for compatibility
 */
export const verifyToken = (req: Request, res: Response, next: NextFunction) => {
  const token = req.headers.authorization?.split(' ')[1];
  if (!token) {
    return res.status(401).json({ message: 'Access denied. No token provided.' });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET!) as TokenPayload;
    // ✅ Map decoded token to req.user with both _id and userId for compatibility
    (req as any).user = {
      _id: decoded.userId,
      userId: decoded.userId,
      email: decoded.email,
      firstName: decoded.firstName,
      lastName: decoded.lastName,
      userRole: decoded.userRole,
    };
    next();
  } catch (error) {
    console.error('Error in auth :', error);
    res.status(401).json({ message: 'Invalid token.' });
  }
};