// src/utils/logger.ts
import winston from 'winston';
import DailyRotateFile from 'winston-daily-rotate-file';
import path from 'path';
import fs from 'fs';

// CRITICAL: Early error capture before main logger setup
const captureEarlyErrors = () => {
  // Ensure logs directory exists FIRST
  const logsDir = path.join(process.cwd(), 'logs');
  try {
    if (!fs.existsSync(logsDir)) {
      fs.mkdirSync(logsDir, { recursive: true, mode: 0o755 });
    }
  } catch (error) {
    console.error('FATAL: Cannot create logs directory:', error);
    process.exit(1);
  }

  // CRITICAL: Immediate synchronous logging for early crashes
  const logEarlyError = (message: string, error?: any) => {
    const timestamp = new Date().toISOString().replace('T', ' ').substr(0, 19);
    const errorStack = error?.stack || error?.message || 'No stack trace available';
    const logMessage = `${timestamp} [ERROR]: ${message}\n${errorStack}\nPID: ${process.pid}\n---\n`;
    
    try {
      // Write to exceptions.log
      const exceptionsPath = path.resolve(logsDir, 'exceptions.log');
      fs.writeFileSync(exceptionsPath, logMessage, { flag: 'a', encoding: 'utf8' });
      
      // Also write to error log with current date
      const errorLogPath = path.resolve(logsDir, `error-${new Date().toISOString().substr(0, 10)}.log`);
      fs.writeFileSync(errorLogPath, logMessage, { flag: 'a', encoding: 'utf8' });
      
      console.error(`[STARTUP ERROR LOGGED] ${message}`);
    } catch (writeError) {
      console.error('FATAL: Cannot write error logs:', writeError);
      console.error('Original error:', message, error);
    }
  };

  // Capture very early uncaught exceptions (before main logger setup)
  process.on('uncaughtException', (error: Error) => {
    logEarlyError('FATAL STARTUP CRASH: Uncaught Exception During Initialization', error);
    setTimeout(() => {
      console.error('Process exiting due to startup uncaught exception');
      process.exit(1);
    }, 100);
  });

  // Capture very early unhandled promise rejections
  process.on('unhandledRejection', (reason: any, promise: Promise<any>) => {
    logEarlyError('FATAL STARTUP CRASH: Unhandled Promise Rejection During Initialization', reason);
    setTimeout(() => {
      console.error('Process exiting due to startup unhandled rejection');
      process.exit(1);
    }, 100);
  });

  return logEarlyError;
};

// CRITICAL: Initialize early error capture IMMEDIATELY
const logEarlyError = captureEarlyErrors();

// Your existing logger setup continues here...
interface CustomLogger extends winston.Logger {
  logAndExit(level: string, message: string, exitCode?: number): void;
}

const logLevels = {
  error: 0,
  warn: 1,
  info: 2,
  http: 3,
  debug: 4,
};

const logColors = {
  error: 'red',
  warn: 'yellow',
  info: 'green',
  http: 'magenta',
  debug: 'white',
};

winston.addColors(logColors);

// Enhanced directory creation with error logging
const ensureLogsDirectory = () => {
  const logsDir = path.join(process.cwd(), 'logs');
  try {
    if (!fs.existsSync(logsDir)) {
      fs.mkdirSync(logsDir, { recursive: true, mode: 0o755 });
      console.log(`✅ Created logs directory: ${logsDir}`);
    }
  } catch (error: any) {
    logEarlyError('FATAL: Failed to create logs directory during startup', error);
    throw error;
  }
};

// Try to create directory, log any errors
try {
  ensureLogsDirectory();
} catch (error) {
  logEarlyError('CRITICAL: Logger initialization failed', error);
  process.exit(1);
}

// File format with error stack traces
const fileFormat = winston.format.combine(
  winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
  winston.format.errors({ stack: true }),
  winston.format.printf(({ level, message, timestamp, stack, ...meta }) => {
    let log = `${timestamp} [${level.toUpperCase()}]: ${message}`;
    if (stack) log += `\n${stack}`;
    if (Object.keys(meta).length) {
      log += `\n${JSON.stringify(meta, null, 2)}`;
    }
    return log;
  })
);

// Console format for development
const consoleFormat = winston.format.combine(
  winston.format.colorize({ all: true }),
  winston.format.timestamp({ format: 'HH:mm:ss' }),
  winston.format.errors({ stack: true }),
  winston.format.printf(({ level, message, timestamp, stack, ...meta }) => {
    let log = `${timestamp} ${level}: ${message}`;
    if (stack) log += `\n${stack}`;
    if (Object.keys(meta).length) {
      log += ` ${JSON.stringify(meta)}`;
    }
    return log;
  })
);

// Enhanced transport creation with error logging
const createTransportSafely = (config: any, transportName: string) => {
  try {
    return new DailyRotateFile(config);
  } catch (error) {
    logEarlyError(`FATAL: Failed to create ${transportName} transport`, error);
    throw error;
  }
};

// CRITICAL: Crash-safe error transport with enhanced error handling
const errorTransport = createTransportSafely({
  filename: path.resolve(process.cwd(), 'logs', 'error-%DATE%.log'),
  datePattern: 'YYYY-MM-DD',
  zippedArchive: true,
  maxSize: '20m',
  maxFiles: '30d',
  level: 'error',
  format: fileFormat,
  handleExceptions: true,
  handleRejections: true,
  options: { flags: 'a' }
}, 'Error');

// Application logs transport
const appTransport = createTransportSafely({
  filename: path.resolve(process.cwd(), 'logs', 'application-%DATE%.log'),
  datePattern: 'YYYY-MM-DD',
  zippedArchive: true,
  maxSize: '20m',
  maxFiles: '30d',
  format: fileFormat,
  handleExceptions: true,
  handleRejections: true,
  options: { flags: 'a' }
}, 'Application');

// Console transport with error handling
let consoleTransport;
try {
  consoleTransport = new winston.transports.Console({
    format: consoleFormat,
    silent: process.env.NODE_ENV === 'test',
    handleExceptions: true,
    handleRejections: true
  });
} catch (error) {
  logEarlyError('FATAL: Failed to create console transport', error);
  throw error;
}

// CRITICAL: Synchronous log write for crashes (enhanced)
const syncLogWrite = (message: string, level: 'error' | 'info' = 'error') => {
  const timestamp = new Date().toISOString().replace('T', ' ').substr(0, 19);
  const logMessage = `${timestamp} [${level.toUpperCase()}]: ${message}\n`;
  
  try {
    // Write to error log
    const errorLogPath = path.resolve(process.cwd(), 'logs', `error-${new Date().toISOString().substr(0, 10)}.log`);
    fs.writeFileSync(errorLogPath, logMessage, { flag: 'a', encoding: 'utf8' });
    
    // Write to application log
    const appLogPath = path.resolve(process.cwd(), 'logs', `application-${new Date().toISOString().substr(0, 10)}.log`);
    fs.writeFileSync(appLogPath, logMessage, { flag: 'a', encoding: 'utf8' });
    
    // CRITICAL: Also write to exceptions.log for crash events
    if (level === 'error') {
      const exceptionsPath = path.resolve(process.cwd(), 'logs', 'exceptions.log');
      fs.writeFileSync(exceptionsPath, logMessage, { flag: 'a', encoding: 'utf8' });
    }
    
    console.error(`[CRASH LOGGED] ${logMessage.trim()}`);
  } catch (writeError) {
    console.error('Failed to write crash log:', writeError);
    // As last resort, try to write to a simple error file
    try {
      fs.writeFileSync('startup-error.log', `${new Date().toISOString()}: ${message}\n`, { flag: 'a' });
    } catch (fallbackError) {
      console.error('Complete logging failure:', fallbackError);
    }
  }
};

// Enhanced logger creation with error handling
let logger: CustomLogger;
try {
  logger = winston.createLogger({
    level: process.env.NODE_ENV === 'production' ? 'info' : 'debug',
    levels: logLevels,
    format: fileFormat,
    transports: [consoleTransport, appTransport, errorTransport],
    exitOnError: false,
    
    // CRITICAL: Dedicated exception handlers with enhanced paths
    exceptionHandlers: [
      new winston.transports.File({ 
        filename: path.resolve(process.cwd(), 'logs', 'exceptions.log'),
        format: fileFormat,
        options: { flags: 'a' }
      }),
      errorTransport
    ],
    
    // CRITICAL: Dedicated rejection handlers  
    rejectionHandlers: [
      new winston.transports.File({ 
        filename: path.resolve(process.cwd(), 'logs', 'rejections.log'),
        format: fileFormat,
        options: { flags: 'a' }
      }),
      errorTransport
    ]
  }) as CustomLogger;

  // Log successful logger initialization
  console.log('✅ Winston logger initialized successfully');
  logger.info('Logger system started', {
    timestamp: new Date().toISOString(),
    pid: process.pid,
    nodeVersion: process.version,
    environment: process.env.NODE_ENV || 'development'
  });

} catch (error) {
  logEarlyError('FATAL: Failed to create Winston logger', error);
  throw error;
}

// CRITICAL: Replace early handlers with main logger handlers
process.removeAllListeners('uncaughtException');
process.removeAllListeners('unhandledRejection');

// Enhanced crash handlers with main logger
process.on('uncaughtException', (error: Error) => {
  const crashMessage = `FATAL CRASH: Uncaught Exception - ${error.message}\nStack: ${error.stack}\nPID: ${process.pid}\nTime: ${new Date().toISOString()}`;
  
  // Synchronous log write to ensure it gets written
  syncLogWrite(crashMessage, 'error');
  
  // Also try async winston logging
  try {
    logger.error('FATAL: Uncaught Exception', {
      error: error.message,
      stack: error.stack,
      pid: process.pid,
      timestamp: new Date().toISOString()
    });
  } catch (e) {
    console.error('Winston async logging failed during crash');
  }
  
  setTimeout(() => {
    console.error('Process exiting due to uncaught exception');
    process.exit(1);
  }, 500);
});

process.on('unhandledRejection', (reason: any, promise: Promise<any>) => {
  const reasonText = String(reason?.stack || reason?.message || reason || '').toLowerCase();
  const reasonCode = String(reason?.code || reason?.cause?.code || '').toUpperCase();
  const reasonName = String(reason?.name || reason?.cause?.name || '').toLowerCase();

  const isTransientMongoNetworkError =
    reasonCode === 'ENOTFOUND' ||
    reasonCode === 'ECONNRESET' ||
    reasonName.includes('mongoserverselectionerror') ||
    reasonName.includes('mongonetworkerror') ||
    reasonText.includes('mongoserverselectionerror') ||
    reasonText.includes('mongonetworkerror') ||
    reasonText.includes('replicasetnoprimary') ||
    reasonText.includes('getaddrinfo enotfound') ||
    reasonText.includes('econnreset');

  const crashMessage = `FATAL CRASH: Unhandled Promise Rejection - ${reason}\nPromise: ${promise}\nPID: ${process.pid}\nTime: ${new Date().toISOString()}`;
  
  // Synchronous log write to ensure it gets written
  syncLogWrite(crashMessage, 'error');
  
  // Also try async winston logging
  try {
    logger.error('FATAL: Unhandled Promise Rejection', {
      reason: reason,
      promise: promise.toString(),
      pid: process.pid,
      timestamp: new Date().toISOString()
    });
  } catch (e) {
    console.error('Winston async logging failed during crash');
  }

  if (isTransientMongoNetworkError) {
    logger.warn('Transient Mongo network rejection detected. Process will continue.', {
      code: reasonCode || undefined,
      name: reasonName || undefined,
    });
    return;
  }

  setTimeout(() => {
    console.error('Process exiting due to unhandled promise rejection');
    process.exit(1);
  }, 500);
});

// Enhanced logAndExit method
logger.logAndExit = function(level: string, message: string, exitCode: number = 1) {
  syncLogWrite(`${message} (EXIT CODE: ${exitCode})`, level as any);
  
  const logMethod = (this as any)[level];
  if (typeof logMethod === 'function') {
    logMethod.call(this, message);
  } else {
    this.error(`Invalid log level '${level}': ${message}`);
  }
  
  setTimeout(() => {
    console.error(`Exiting with code ${exitCode}: ${message}`);
    process.exit(exitCode);
  }, 200);
};

// Graceful shutdown handlers
process.on('SIGINT', () => {
  syncLogWrite('SIGINT received - Graceful shutdown initiated', 'info');
  logger.info('SIGINT received - Initiating graceful shutdown');
  setTimeout(() => process.exit(0), 200);
});

process.on('SIGTERM', () => {
  syncLogWrite('SIGTERM received - Graceful shutdown initiated', 'info');
  logger.info('SIGTERM received - Initiating graceful shutdown');
  setTimeout(() => process.exit(0), 200);
});

// ✅ FIX: Request logger with proper typing
let requestLogger: winston.Logger;
try {
  requestLogger = winston.createLogger({
    level: 'info',
    levels: logLevels,
    transports: [
      new DailyRotateFile({
        filename: path.resolve(process.cwd(), 'logs', 'requests-%DATE%.log'),
        datePattern: 'YYYY-MM-DD',
        zippedArchive: true,
        maxSize: '50m',
        maxFiles: '14d',
        format: fileFormat
      })
    ]
  });
} catch (error) {
  logEarlyError('FATAL: Failed to create request logger', error);
  throw error;
}

// ✅ FIX: Security logger with proper typing
let securityLogger: winston.Logger;
try {
  securityLogger = winston.createLogger({
    level: 'warn',
    levels: logLevels,
    transports: [
      new DailyRotateFile({
        filename: path.resolve(process.cwd(), 'logs', 'security-%DATE%.log'),
        datePattern: 'YYYY-MM-DD',
        zippedArchive: true,
        maxSize: '10m',
        maxFiles: '60d',
        format: fileFormat
      })
    ]
  });
} catch (error) {
  logEarlyError('FATAL: Failed to create security logger', error);
  throw error;
}

// Add comprehensive error handling to all transports
[errorTransport, appTransport].forEach((transport, index) => {
  transport.on('error', (error: Error) => {
    console.error(`Transport ${index} error:`, error);
    syncLogWrite(`Transport ${index} error: ${error.message}`, 'error');
  });
  
  transport.on('open', () => {
    console.log(`✅ Transport ${index} opened successfully`);
  });
  
  transport.on('close', () => {
    console.log(`Transport ${index} closed`);
  });
});

// ✅ FIX: Export with explicit typing
export {
  logger,
  requestLogger,
  securityLogger
};

export default logger;
