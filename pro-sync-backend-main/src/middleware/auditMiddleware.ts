import { Request, Response, NextFunction } from 'express';
import { auditLogger } from '../utils/auditLogger';
import requestIp from 'request-ip';

interface AuditRequest extends Request {
  auditData?: {
    resource: string;
    action: 'CREATE' | 'UPDATE' | 'DELETE';
    resourceId?: string;
    beforeData?: any;
    userId?: string;
    userEmail?: string;
  };
}

// ✅ Middleware to capture data BEFORE operations
export const beforeAuditMiddleware = (resource: string) => {
  return async (req: AuditRequest, res: Response, next: NextFunction) => {
    try {
      // Initialize audit data
      req.auditData = {
        resource,
        action: getActionFromMethod(req.method),
        userId: getUserIdFromRequest(req),
        userEmail: getUserEmailFromRequest(req)
      };

      // For UPDATE/DELETE operations, capture the current state
      if (req.auditData.action === 'UPDATE' || req.auditData.action === 'DELETE') {
        const resourceId = extractResourceId(req);
        if (resourceId) {
          req.auditData.resourceId = resourceId;
          // You'll need to implement getResourceById for each resource type
          req.auditData.beforeData = await getResourceById(resource, resourceId);
        }
      }

      next();
    } catch (error) {
      console.error('Error in before audit middleware:', error);
      next(); // Continue even if audit fails
    }
  };
};

// ✅ Middleware to capture data AFTER successful operations
export const afterAuditMiddleware = (req: AuditRequest, res: Response, next: NextFunction) => {
  try {
    if (!req.auditData) return next();

    const clientIP = requestIp.getClientIp(req) || 'unknown';
    const userAgent = req.headers['user-agent'] || 'unknown';
    const metadata = {
      method: req.method,
      url: req.url,
      location: 'Unknown' // You can enhance this with location data
    };

    // Handle different actions
    if (req.auditData.action === 'CREATE') {
      // For CREATE, log the created data
      auditLogger.logCreate(
        req.auditData.resource,
        req.auditData.resourceId || 'new',
        req.body, // The data that was created
        req.auditData.userId || 'unknown',
        req.auditData.userEmail || 'unknown',
        clientIP,
        userAgent,
        metadata
      );
    } else if (req.auditData.action === 'UPDATE') {
      // For UPDATE, compare before and after
      const modifiedFields = getModifiedFields(req.auditData.beforeData, req.body);
      auditLogger.logUpdate(
        req.auditData.resource,
        req.auditData.resourceId || 'unknown',
        req.auditData.beforeData,
        req.body, // The updated data
        modifiedFields,
        req.auditData.userId || 'unknown',
        req.auditData.userEmail || 'unknown',
        clientIP,
        userAgent,
        metadata
      );
    } else if (req.auditData.action === 'DELETE') {
      // For DELETE, log what was deleted
      auditLogger.logDelete(
        req.auditData.resource,
        req.auditData.resourceId || 'unknown',
        req.auditData.beforeData,
        req.auditData.userId || 'unknown',
        req.auditData.userEmail || 'unknown',
        clientIP,
        userAgent,
        metadata
      );
    }

    next();
  } catch (error) {
    console.error('Error in after audit middleware:', error);
    next(); // Continue even if audit fails
  }
};

// ✅ Helper functions
const getActionFromMethod = (method: string): 'CREATE' | 'UPDATE' | 'DELETE' => {
  switch (method.toLowerCase()) {
    case 'post': return 'CREATE';
    case 'put':
    case 'patch': return 'UPDATE';
    case 'delete': return 'DELETE';
    default: return 'CREATE';
  }
};

const getUserIdFromRequest = (req: Request): string => {
  // Try to get user ID from various sources
  return (req as any).user?.id || 
         (req as any).user?._id || 
         (req as any).userId ||
         req.body?.updatedBy ||
         req.body?.createdBy ||
         'unknown';
};

const getUserEmailFromRequest = (req: Request): string => {
  return (req as any).user?.email || 
         req.body?.userEmail ||
         'unknown';
};

const extractResourceId = (req: Request): string | null => {
  return req.params?.id || 
         req.body?.id || 
         req.body?._id || 
         null;
};

const getModifiedFields = (before: any, after: any): string[] => {
  if (!before || !after) return [];
  
  const modifiedFields: string[] = [];
  
  for (const key in after) {
    if (JSON.stringify(before[key]) !== JSON.stringify(after[key])) {
      modifiedFields.push(key);
    }
  }
  
  return modifiedFields;
};

// ✅ You'll need to implement this for each resource type
const getResourceById = async (resource: string, id: string): Promise<any> => {
  // This is a placeholder - implement based on your models
  try {
    switch (resource.toLowerCase()) {
      case 'user':
        // const User = require('../models/User');
        // return await User.findById(id);
        break;
      case 'client':
        // const Client = require('../models/Client');
        // return await Client.findById(id);
        break;
      // Add other resource types
      default:
        return null;
    }
  } catch (error) {
    console.error(`Error fetching ${resource} with ID ${id}:`, error);
    return null;
  }
};
