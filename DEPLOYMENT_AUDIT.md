# 🔍 PROSync Deployment Audit Report

This document lists all requirements for deploying PROSync on a new server.

---

## ✅ What's Already Configured

| Item | Status | Notes |
|------|--------|-------|
| PM2 Ecosystem Config | ✅ Ready | Unified config at project root |
| Environment Templates | ✅ Ready | `.env.example` for both projects |
| Auto-seeding | ✅ Ready | Roles & calculation settings seed on startup |
| API Base URL | ✅ Configurable | Uses `NEXT_PUBLIC_API_BASE_URL` env var |
| Build Scripts | ✅ Ready | `npm run build` works for both |
| **Push Notifications** | ✅ Ready | **Web Push (VAPID) - No Firebase needed** |

---

## 🔴 Critical: Required External Configurations

### 1. ~~Firebase Admin SDK~~ ❌ REMOVED
> Firebase FCM has been replaced with **Web Push (VAPID)**. No `secret.json` required!

Push notifications now use the `web-push` npm package with VAPID keys. This is a free, self-hosted solution.

---

### 2. VAPID Keys (Web Push Notifications) ✅ REQUIRED
**Required for**: Browser push notifications

**Generate Keys:**
```bash
npx web-push generate-vapid-keys
```

**Add to `.env`:**
```env
VAPID_PUBLIC_KEY=BxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxV
VAPID_PRIVATE_KEY=xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
VAPID_SUBJECT=mailto:admin@yourdomain.com
```

---

### 3. SMTP/Email Configuration
**Required for**: OTP emails, onboarding, notifications

**Gmail Setup:**
1. Enable 2-Factor Authentication on your Google account
2. Generate App Password: Google Account → Security → App Passwords
3. Use the 16-character app password

**Add to `.env`:**
```env
EMAIL_USER=your-email@gmail.com
EMAIL_PASS=your-16-char-app-password
```

**Note**: Code references `static/images/logo.jpg` for email templates - ensure this file exists.

---

### 4. MongoDB
**Required for**: All data storage

**Options:**
- **Local**: Install MongoDB 6.x+ on server
- **Atlas**: Use MongoDB Atlas (cloud)

**Add to `.env`:**
```env
DB_URI_PROD=mongodb://127.0.0.1:27017/prosync
# OR for Atlas:
DB_URI_PROD=mongodb+srv://user:pass@cluster.mongodb.net/prosync
```

---

### 5. SSL Certificates
**Required for**: HTTPS frontend

**Files needed in `step-track-main/certificates/`:**
- `localhost+3.pem` (certificate)
- `localhost+3-key.pem` (private key)

**Generate for production:**
```bash
# Using Let's Encrypt
sudo certbot certonly --standalone -d yourdomain.com
```

---

## 🟡 Optional: AI Features

### Gemini AI
```env
GEMINI_API_KEY=your-gemini-api-key
```

### OpenAI
```env
OPENAI_API_KEY=your-openai-api-key
```

### Google Cloud TTS
Requires `GOOGLE_APPLICATION_CREDENTIALS` pointing to service account JSON.

---

## 📁 Required Directory Structure

```
pro-sync-backend-main/
├── .env                    # ⚠️ Must create from .env.example
├── secret.json             # ⚠️ Firebase service account
├── static/
│   └── images/
│       └── logo.jpg        # ⚠️ Required for email templates
├── logs/                   # Created automatically
└── dist/                   # Created by build

step-track-main/
├── .env or .env.local      # Optional
├── certificates/           # ⚠️ SSL certificates
│   ├── localhost+3.pem
│   └── localhost+3-key.pem
└── .next/                  # Created by build
```

---

## 🔧 First-Time Setup Checklist

1. [ ] Clone repository to server
2. [ ] Copy `pro-sync-backend-main/.env.example` to `.env`
3. [ ] Fill in all required environment variables
4. [ ] Create/copy `secret.json` for Firebase
5. [ ] Ensure `static/images/logo.jpg` exists
6. [ ] Generate or copy SSL certificates
7. [ ] Install dependencies: `npm install` in both directories
8. [ ] Build projects: `npm run build` in both directories
9. [ ] Start with PM2: `pm2 start ecosystem.config.js --env production`

---

## ⚠️ Known Hardcoded Values (Minor)

| File | Issue | Impact |
|------|-------|--------|
| `taskHistory/page.jsx:426` | Hardcoded `localhost:8080` | Only affects "Open Folder" feature |
| `DashBoard.jsx:527` | Hardcoded `localhost:8080` | Only affects local folder opening |

These are for a local desktop agent feature and won't affect core functionality.

---

## 🚀 Quick Deploy Command

After completing the checklist above:
```bash
chmod +x scripts/deploy.sh && ./scripts/deploy.sh
```
