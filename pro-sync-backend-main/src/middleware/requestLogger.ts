// src/middleware/requestLogger.ts
import { Request, Response, NextFunction } from 'express';
import { logger, requestLogger } from '../utils/logger';
import geoip from 'geoip-lite';
import requestIp from 'request-ip';

// ✅ FIXED: Properly define the auditData interface
interface AuditData {
  resource?: string;
  action?: 'CREATE' | 'UPDATE' | 'DELETE';
  resourceId?: string;
  beforeData?: any;
  afterData?: any;
  modifiedFields?: string[];
}

interface LogRequest extends Request {
  startTime?: number;
  // ✅ FIXED: Properly type the auditData property
  auditData?: AuditData;
}

const getClientIP = (req: Request): string => {
  const ip = requestIp.getClientIp(req);
  
  if (!ip) {
    let fallbackIp = (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() ||
                     (req.headers['x-real-ip'] as string) ||
                     req.socket.remoteAddress ||
                     req.ip ||
                     'unknown';
    
    if (fallbackIp === '::1' || fallbackIp === '::ffff:127.0.0.1') {
      fallbackIp = '127.0.0.1';
    }
    
    if (fallbackIp.startsWith('::ffff:')) {
      fallbackIp = fallbackIp.substring(7);
    }
    
    return fallbackIp;
  }
  
  return ip;
};

const getLocationFromIP = (ip: string) => {
  if (ip === '127.0.0.1' || ip === 'localhost' || ip === 'unknown' || 
      ip.startsWith('192.168.') || ip.startsWith('10.') || 
      ip.startsWith('172.16.') || ip.startsWith('169.254.')) {
    return {
      country: 'Local',
      region: 'Local',
      city: 'Local',
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      coordinates: [0, 0],
      range: null,
      isp: 'Local Network'
    };
  }

  const geo = geoip.lookup(ip);
  if (!geo) {
    return {
      country: 'Unknown',
      region: 'Unknown', 
      city: 'Unknown',
      timezone: 'Unknown',
      coordinates: [0, 0],
      range: null,
      isp: 'Unknown'
    };
  }

  return {
    country: geo.country || 'Unknown',
    region: geo.region || 'Unknown',
    city: geo.city || 'Unknown',
    timezone: geo.timezone || 'Unknown',
    coordinates: geo.ll || [0, 0],
    range: geo.range || null,
    isp: geo.range ? `IP Range: ${geo.range[0]}-${geo.range[1]}` : 'Unknown ISP'
  };
};

// ✅ FIXED: Function to detect auditable operations
const detectAuditableOperation = (req: LogRequest): AuditData | null => {
  const method = req.method.toLowerCase();
  const url = req.url.toLowerCase();
  
  // Define resource mappings
  const resourceMappings: { [key: string]: string } = {
    '/user': 'User',
    '/client': 'Client', 
    '/project': 'Project',
    '/task': 'Task',
    '/error': 'Error',
    '/coordinator': 'Coordinator'
  };

  // Find matching resource
  const resourcePath = Object.keys(resourceMappings).find(path => url.includes(path));
  if (!resourcePath) return null;

  // Determine action based on HTTP method
  let action: 'CREATE' | 'UPDATE' | 'DELETE' | null = null;
  if (method === 'post' && !url.includes('/get-') && !url.includes('/list')) {
    action = 'CREATE';
  } else if (method === 'put' || method === 'patch') {
    action = 'UPDATE';
  } else if (method === 'delete') {
    action = 'DELETE';
  }

  if (!action) return null;

  return {
    resource: resourceMappings[resourcePath],
    action,
    resourceId: extractResourceId(req) || 'unknown'
  };
};

// ✅ FIXED: Extract resource ID from request
const extractResourceId = (req: LogRequest): string | null => {
  // Try to get ID from URL params
  if (req.params && req.params.id) {
    return req.params.id;
  }
  
  // Try to get ID from request body
  if (req.body && (req.body.id || req.body._id)) {
    return req.body.id || req.body._id;
  }
  
  // Try to extract from URL path
  const urlParts = req.url.split('/');
  const idPattern = /^[a-fA-F0-9]{24}$/; // MongoDB ObjectId pattern
  for (const part of urlParts) {
    if (idPattern.test(part)) {
      return part;
    }
  }
  
  return null;
};

const requestLoggerMiddleware = (req: LogRequest, res: Response, next: NextFunction): void => {
  req.startTime = Date.now();
  
  const clientIP = getClientIP(req);
  const userAgent = req.headers['user-agent'] || 'unknown';
  const locationData = getLocationFromIP(clientIP);
  
  // ✅ FIXED: Detect audit-worthy operations based on HTTP method and URL
  const auditableOperations = detectAuditableOperation(req);
  if (auditableOperations) {
    req.auditData = auditableOperations;
  }

  // ✅ Use requestLogger for request logs
  requestLogger.info('Incoming Request', {
    method: req.method,
    url: req.url,
    ip: clientIP,
    userAgent,
    timestamp: new Date().toISOString(),
    location: {
      country: locationData.country,
      region: locationData.region,
      city: locationData.city,
      timezone: locationData.timezone,
      coordinates: locationData.coordinates,
      isp: locationData.isp
    },
    // ✅ FIXED: Include audit info if available
    auditInfo: req.auditData ? {
      resource: req.auditData.resource,
      action: req.auditData.action
    } : undefined,
    headers: {
      'content-type': req.headers['content-type'],
      'authorization': req.headers.authorization ? '[REDACTED]' : undefined,
      'user-agent': userAgent,
      'accept-language': req.headers['accept-language'],
      'x-forwarded-for': req.headers['x-forwarded-for'],
      'x-real-ip': req.headers['x-real-ip']
    },
    body: req.method !== 'GET' && req.body ? safeBody(req.url, req.body) : undefined
  });

  // Detect suspicious activity
  const suspiciousPatterns: RegExp[] = [
    /\.\.\//,           // Path traversal
    /<script>/i,        // XSS attempts
    /union.*select/i,   // SQL injection
    /eval\(/i,          // Code injection
    /cmd=/i,            // Command injection
    /etc\/passwd/i,     // File access attempts
  ];

  const isSuspicious = suspiciousPatterns.some(pattern => 
    pattern.test(req.url) || 
    (req.body && pattern.test(JSON.stringify(req.body)))
  );

  if (isSuspicious) {
    // ✅ Use main logger for security warnings (these should go to main logs)
    logger.warn('Suspicious Request Detected', {
      method: req.method,
      url: req.url,
      ip: clientIP,
      userAgent,
      location: locationData,
      body: req.body,
      timestamp: new Date().toISOString(),
      severity: 'HIGH'
    });
  }

  // Log response when finished
  res.on('finish', () => {
    const duration = req.startTime ? Date.now() - req.startTime : 0;
    const logLevel = res.statusCode >= 400 ? 'error' : 'info';
    
    // ✅ Use requestLogger for request completion logs
    requestLogger[logLevel]('Request Completed', {
      method: req.method,
      url: req.url,
      ip: clientIP,
      statusCode: res.statusCode,
      duration: `${duration}ms`,
      timestamp: new Date().toISOString(),
      responseSize: res.get('content-length') || 0,
      location: `${locationData.city}, ${locationData.region}, ${locationData.country}`,
      coordinates: locationData.coordinates,
      // ✅ FIXED: Include audit completion info
      auditProcessed: req.auditData ? true : false
    });

    // ✅ ALSO log HTTP errors to main logger for application/error logs
    if (res.statusCode >= 400) {
      logger[logLevel]('HTTP Error Response', {
        method: req.method,
        url: req.url,
        ip: clientIP,
        statusCode: res.statusCode,
        duration: `${duration}ms`,
        userAgent,
        timestamp: new Date().toISOString()
      });
    }

    // Enhanced failed authentication logging with location
    if (res.statusCode === 401 || res.statusCode === 403) {
      // ✅ Use main logger for authentication failures (security events)
      logger.warn('Authentication/Authorization Failed', {
        method: req.method,
        url: req.url,
        ip: clientIP,
        statusCode: res.statusCode,
        userAgent,
        location: locationData,
        timestamp: new Date().toISOString(),
        severity: res.statusCode === 401 ? 'MEDIUM' : 'HIGH'
      });
    }
  });

  next();
};

// ─── Body redaction ────────────────────────────────────────────────
// Request bodies are written to disk. Never persist credentials or personal data.
const SENSITIVE_KEYS = new Set([
  'password', 'newpassword', 'oldpassword', 'confirmpassword', 'otp', 'token', 'refreshtoken',
  'aadhaar', 'pan', 'bankaccount', 'bankaccountconfirm', 'accountnoenc', 'licensekey', 'productkey',
  'phone', 'altphone', 'personalemail', 'medicalnotes', 'familynotes',
]);
// Routes whose bodies are personal by nature — log that a body existed, not what it was.
const OMIT_BODY_ROUTES = [/\/hr\//i, /\/login\b/i, /\/change-password\b/i, /\/verify-otp\b/i, /\/send-otp\b/i];

function redact(value: any, depth = 0): any {
  if (depth > 6 || value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.slice(0, 50).map((v) => redact(v, depth + 1));
  const out: any = {};
  for (const [k, v] of Object.entries(value)) {
    out[k] = SENSITIVE_KEYS.has(k.toLowerCase()) ? '[REDACTED]' : redact(v, depth + 1);
  }
  return out;
}

export function safeBody(url: string, body: any): string | undefined {
  if (!body || (typeof body === 'object' && !Object.keys(body).length)) return undefined;
  if (OMIT_BODY_ROUTES.some((r) => r.test(url || ''))) return '[omitted: sensitive route]';
  try {
    return JSON.stringify(redact(body)).substring(0, 1000);
  } catch {
    return '[unserializable body]';
  }
}

export default requestLoggerMiddleware;

// ✅ Export the interfaces and functions for use in other files
export { AuditData, LogRequest };
