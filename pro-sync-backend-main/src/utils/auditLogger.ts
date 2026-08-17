import fs from 'fs';
import path from 'path';

interface AuditLogEntry {
  timestamp: string;
  action: 'CREATE' | 'UPDATE' | 'DELETE';
  resource: string;
  resourceId: string;
  userId: string;
  userEmail?: string;
  ip: string;
  userAgent: string;
  changes?: {
    before?: any;
    after?: any;
    fields?: string[];
  };
  metadata?: {
    method: string;
    url: string;
    location?: string;
  };
}

class AuditLogger {
  private auditDir: string;

  constructor() {
    this.auditDir = path.join(process.cwd(), 'logs', 'audit');
    this.ensureAuditDirectory();
  }

  private ensureAuditDirectory(): void {
    if (!fs.existsSync(this.auditDir)) {
      fs.mkdirSync(this.auditDir, { recursive: true });
    }
  }

  private getAuditFilePath(): string {
    const now = new Date();
    const dateStr = now.toISOString().split('T')[0]; // YYYY-MM-DD
    return path.join(this.auditDir, `audit-${dateStr}.txt`);
  }

  private formatLogEntry(entry: AuditLogEntry): string {
    const separator = '='.repeat(80);
    const timestamp = new Date(entry.timestamp).toLocaleString('en-US', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false
    });

    let logText = `\n${separator}\n`;
    logText += `🕒 TIMESTAMP: ${timestamp} (IST)\n`;
    logText += `🔄 ACTION: ${entry.action}\n`;
    logText += `📦 RESOURCE: ${entry.resource}\n`;
    logText += `🆔 RESOURCE ID: ${entry.resourceId}\n`;
    logText += `👤 USER ID: ${entry.userId}\n`;
    
    if (entry.userEmail) {
      logText += `📧 USER EMAIL: ${entry.userEmail}\n`;
    }
    
    logText += `🌐 IP ADDRESS: ${entry.ip}\n`;
    logText += `🖥️ USER AGENT: ${entry.userAgent}\n`;
    
    if (entry.metadata) {
      logText += `📍 HTTP METHOD: ${entry.metadata.method}\n`;
      logText += `🔗 URL: ${entry.metadata.url}\n`;
      
      if (entry.metadata.location) {
        logText += `📍 LOCATION: ${entry.metadata.location}\n`;
      }
    }

    // Log changes based on action type
    if (entry.changes) {
      if (entry.action === 'CREATE' && entry.changes.after) {
        logText += `\n📝 CREATED DATA:\n`;
        logText += this.formatJsonData(entry.changes.after);
      } else if (entry.action === 'UPDATE') {
        if (entry.changes.before) {
          logText += `\n📝 BEFORE UPDATE:\n`;
          logText += this.formatJsonData(entry.changes.before);
        }
        if (entry.changes.after) {
          logText += `\n📝 AFTER UPDATE:\n`;
          logText += this.formatJsonData(entry.changes.after);
        }
        if (entry.changes.fields && entry.changes.fields.length > 0) {
          logText += `\n📋 MODIFIED FIELDS: ${entry.changes.fields.join(', ')}\n`;
        }
      } else if (entry.action === 'DELETE' && entry.changes.before) {
        logText += `\n📝 DELETED DATA:\n`;
        logText += this.formatJsonData(entry.changes.before);
      }
    }

    logText += `${separator}\n`;
    return logText;
  }

  private formatJsonData(data: any): string {
    try {
      const formatted = JSON.stringify(data, this.jsonReplacer, 2);
      return formatted.split('\n').map(line => `   ${line}`).join('\n') + '\n';
    } catch (error) {
      return `   Error formatting data: ${error}\n`;
    }
  }

  private jsonReplacer(key: string, value: any): any {
    // Hide sensitive information
    const sensitiveFields = ['password', 'token', 'secret', 'key', 'auth'];
    if (sensitiveFields.some(field => key.toLowerCase().includes(field))) {
      return '[REDACTED]';
    }
    
    // Format dates nicely
    if (value instanceof Date) {
      return value.toISOString();
    }
    
    return value;
  }

  public log(entry: AuditLogEntry): void {
    try {
      const filePath = this.getAuditFilePath();
      const formattedEntry = this.formatLogEntry(entry);
      
      // Append to file
      fs.appendFileSync(filePath, formattedEntry, 'utf8');
      
      console.log(`✅ Audit log written: ${entry.action} on ${entry.resource}:${entry.resourceId}`);
    } catch (error) {
      console.error('❌ Failed to write audit log:', error);
    }
  }

  public logCreate(resource: string, resourceId: string, createdData: any, userId: string, userEmail: string, ip: string, userAgent: string, metadata?: any): void {
    this.log({
      timestamp: new Date().toISOString(),
      action: 'CREATE',
      resource,
      resourceId,
      userId,
      userEmail,
      ip,
      userAgent,
      changes: { after: createdData },
      metadata
    });
  }

  public logUpdate(resource: string, resourceId: string, beforeData: any, afterData: any, modifiedFields: string[], userId: string, userEmail: string, ip: string, userAgent: string, metadata?: any): void {
    this.log({
      timestamp: new Date().toISOString(),
      action: 'UPDATE',
      resource,
      resourceId,
      userId,
      userEmail,
      ip,
      userAgent,
      changes: { 
        before: beforeData, 
        after: afterData, 
        fields: modifiedFields 
      },
      metadata
    });
  }

  public logDelete(resource: string, resourceId: string, deletedData: any, userId: string, userEmail: string, ip: string, userAgent: string, metadata?: any): void {
    this.log({
      timestamp: new Date().toISOString(),
      action: 'DELETE',
      resource,
      resourceId,
      userId,
      userEmail,
      ip,
      userAgent,
      changes: { before: deletedData },
      metadata
    });
  }
}

export const auditLogger = new AuditLogger();
