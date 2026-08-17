# 🚀 PROSync v5 - Production Deployment Guide

## Quick Start (One Command)

### Linux (Ubuntu 22.04)
```bash
chmod +x scripts/deploy.sh && ./scripts/deploy.sh
```

### Windows (PowerShell as Administrator)
```powershell
.\scripts\deploy.ps1
```

---

## 📋 Prerequisites

| Requirement | Version | Check Command |
|-------------|---------|---------------|
| Node.js | 20.x+ | `node -v` |
| npm | 10.x+ | `npm -v` |
| PM2 | Latest | `npm install -g pm2` |
| MongoDB | 6.x+ | Local or Atlas |

---

## 🔧 Manual Deployment Steps

### 1. Clone and Setup
```bash
git clone <your-repo-url>
cd PROSync
```

### 2. Configure Environment

**Backend:**
```bash
cp pro-sync-backend-main/.env.example pro-sync-backend-main/.env
# Edit .env with your settings
nano pro-sync-backend-main/.env
```

**Frontend (optional):**
```bash
cp step-track-main/.env.example step-track-main/.env.local
```

### 3. Install Dependencies
```bash
cd pro-sync-backend-main && npm install
cd ../step-track-main && npm install
```

### 4. Build Projects
```bash
cd pro-sync-backend-main && npm run build
cd ../step-track-main && npm run build
```
ls

### 5. Start with PM2
```bash
# From project root
pm2 start ecosystem.config.js --env production
pm2 save
pm2 startup  # For auto-start on reboot
```

---

## 📊 PM2 Management

| Command | Description |
|---------|-------------|
| `pm2 status` | View all running apps |
| `pm2 logs` | Live logs from all apps |
| `pm2 logs prosync-api` | Backend logs only |
| `pm2 logs prosync-frontend` | Frontend logs only |
| `pm2 restart all` | Restart all apps |
| `pm2 monit` | CPU/Memory dashboard |
| `pm2 stop all` | Stop all apps |

---

## 🔄 Update Workflow

After code changes:
```bash
git pull origin main

# Rebuild backend
cd pro-sync-backend-main
npm run build
pm2 restart prosync-api

# Rebuild frontend
cd ../step-track-main
npm run build
pm2 restart prosync-frontend
```

---

## 🔒 SSL Certificates

For production, replace the self-signed certificates:
```
step-track-main/certificates/
├── your-domain.pem       # Certificate
└── your-domain-key.pem   # Private key
```

Generate with Let's Encrypt:
```bash
sudo certbot certonly --standalone -d yourdomain.com
```

---

## 🛠️ Troubleshooting

### Build Errors
```bash
# Clear and rebuild
rm -rf pro-sync-backend-main/dist
cd pro-sync-backend-main && npm run build
```

### PM2 Issues
```bash
pm2 kill          # Stop PM2 daemon
pm2 start ecosystem.config.js --env production
```

### Port Already in Use
```bash
# Find process using port
lsof -i :8080  # Linux
netstat -ano | findstr :8080  # Windows

# Kill the process
kill -9 <PID>  # Linux
taskkill /F /PID <PID>  # Windows
```

---

## 📁 Project Structure

```
PROSync/
├── ecosystem.config.js     # Unified PM2 config
├── scripts/
│   ├── deploy.sh          # Linux deployment
│   └── deploy.ps1         # Windows deployment
├── pro-sync-backend-main/
│   ├── .env               # Environment config
│   ├── .env.example       # Template
│   └── dist/              # Compiled backend
├── step-track-main/
│   ├── certificates/      # SSL certs
│   └── .next/             # Built frontend
└── logs/                  # PM2 logs
```