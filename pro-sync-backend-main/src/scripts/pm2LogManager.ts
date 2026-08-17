// src/scripts/pm2LogManager.ts
import fs from 'fs';
import path from 'path';
import { exec } from 'child_process';
import { promisify } from 'util';
import { logger } from '../utils/logger';

const execAsync = promisify(exec);

interface LogManagerConfig {
  logsDir?: string;
  archiveDir?: string;
  maxDays?: number;
  compressDays?: number;
}

class PM2LogManager {
  private logsDir: string;
  private archiveDir: string;
  private maxDays: number;
  private compressDays: number;

  constructor(config: LogManagerConfig = {}) {
    this.logsDir = config.logsDir || './logs/pm2';
    this.archiveDir = config.archiveDir || './logs/pm2/archive';
    this.maxDays = config.maxDays || 30;
    this.compressDays = config.compressDays || 7;
  }

  async rotatePM2Logs(): Promise<void> {
    const today = new Date().toISOString().split('T')[0];
    
    try {
      // Create archive directory if it doesn't exist
      if (!fs.existsSync(this.archiveDir)) {
        fs.mkdirSync(this.archiveDir, { recursive: true });
      }

      // Get current log files
      const logFiles = ['combined.log', 'out.log', 'error.log'];
      
      for (const logFile of logFiles) {
        const currentLogPath = path.join(this.logsDir, logFile);
        const archivedLogPath = path.join(this.archiveDir, `${logFile}.${today}`);
        
        if (fs.existsSync(currentLogPath)) {
          // Copy current log to archive
          fs.copyFileSync(currentLogPath, archivedLogPath);
          
          // Clear current log file
          fs.writeFileSync(currentLogPath, '');
          
          logger.info(`Rotated ${logFile} to ${archivedLogPath}`);
        }
      }

      // Clean old logs
      await this.cleanOldLogs();
      
      // Compress old logs
      await this.compressOldLogs();
      
    } catch (error) {
      logger.error('Error rotating PM2 logs', { 
        error: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  }

  private async cleanOldLogs(): Promise<void> {
    try {
      if (!fs.existsSync(this.archiveDir)) return;

      const files = fs.readdirSync(this.archiveDir);
      const cutoffDate = new Date();
      cutoffDate.setDate(cutoffDate.getDate() - this.maxDays);

      for (const file of files) {
        const filePath = path.join(this.archiveDir, file);
        const stats = fs.statSync(filePath);
        
        if (stats.mtime < cutoffDate) {
          fs.unlinkSync(filePath);
          logger.info(`Removed old log file: ${file}`);
        }
      }
    } catch (error) {
      logger.error('Error cleaning old logs', { 
        error: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  }

  private async compressOldLogs(): Promise<void> {
    const compressCutoff = new Date();
    compressCutoff.setDate(compressCutoff.getDate() - this.compressDays);

    try {
      if (!fs.existsSync(this.archiveDir)) return;

      const files = fs.readdirSync(this.archiveDir);
      
      for (const file of files) {
        if (file.endsWith('.gz')) continue; // Skip already compressed files
        
        const filePath = path.join(this.archiveDir, file);
        const stats = fs.statSync(filePath);
        
        if (stats.mtime < compressCutoff) {
          try {
            await execAsync(`gzip "${filePath}"`);
            logger.info(`Compressed ${file}`);
          } catch (error) {
            logger.error(`Error compressing ${file}`, { 
              error: error instanceof Error ? error.message : 'Unknown error'
            });
          }
        }
      }
    } catch (error) {
      logger.error('Error compressing logs', { 
        error: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  }
}

// Execute if run directly
if (require.main === module) {
  const logManager = new PM2LogManager();
  logManager.rotatePM2Logs();
}

export default PM2LogManager;
