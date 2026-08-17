// src/middleware/security.ts
import { Application, Request, Response, NextFunction } from 'express';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import mongoSanitize from 'express-mongo-sanitize';
import hpp from 'hpp';
import cors from 'cors';
import createDOMPurify from 'dompurify';
import { JSDOM } from 'jsdom';
import { logger } from '../utils/logger';

const window = new JSDOM('').window;
const DOMPurify = createDOMPurify(window as unknown as Window & typeof globalThis);


interface SecurityConfig {
  allowedOrigins?: string[];
}

const xssProtection = (req: Request, res: Response, next: NextFunction) => {
  const sanitizeObject = (obj: any, path = ''): any => {
    if (obj === null || obj === undefined) return obj;
    
    if (typeof obj === 'string') {
      const original = obj;
      const sanitized = DOMPurify.sanitize(obj, { 
        ALLOWED_TAGS: [],
        ALLOWED_ATTR: [],
        KEEP_CONTENT: true
      });
      
      if (original !== sanitized) {
        logger.warn('Potential XSS attempt detected and sanitized', {
          path,
          original: original.substring(0, 200),
          sanitized: sanitized.substring(0, 200),
          ip: req.ip,
          userAgent: req.headers['user-agent'],
          url: req.url
        });
      }
      
      return sanitized;
    }
    
    if (Array.isArray(obj)) {
      return obj.map((item, index) => sanitizeObject(item, `${path}[${index}]`));
    }
    
    if (typeof obj === 'object') {
      const sanitized: any = {};
      for (const key in obj) {
        if (obj.hasOwnProperty(key)) {
          sanitized[key] = sanitizeObject(obj[key], path ? `${path}.${key}` : key);
        }
      }
      return sanitized;
    }
    
    return obj;
  };

  if (req.body) req.body = sanitizeObject(req.body, 'body');
  if (req.query) req.query = sanitizeObject(req.query, 'query');
  if (req.params) req.params = sanitizeObject(req.params, 'params');

  next();
};

const setupSecurityMiddleware = (app: Application, config?: SecurityConfig): void => {
  const {
    allowedOrigins = [process.env.ALLOWED_ORIGINS || 'http://localhost:3000']
  } = config || {};

  app.use(helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        scriptSrc: ["'self'"],
        imgSrc: ["'self'", "data:", "https:"],
        connectSrc: ["'self'"],
        fontSrc: ["'self'"],
        objectSrc: ["'none'"],
        mediaSrc: ["'self'"],
        frameSrc: ["'none'"]
      }
    },
    crossOriginEmbedderPolicy: false
  }));

  app.use(cors({
    origin: allowedOrigins,
    credentials: true,
    optionsSuccessStatus: 200
  }));

  // NO GLOBAL RATE LIMIT - only specific route limits
  app.use(mongoSanitize());
  app.use(xssProtection);
  app.use(hpp());
};

export default setupSecurityMiddleware;
