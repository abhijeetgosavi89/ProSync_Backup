# 🚀 PROSync v5

[![Node.js](https://img.shields.io/badge/Node.js-20.x-green?logo=node.js)](https://nodejs.org/)
[![Next.js](https://img.shields.io/badge/Next.js-15-black?logo=next.js)](https://nextjs.org/)
[![MongoDB](https://img.shields.io/badge/MongoDB-6.x-green?logo=mongodb)](https://mongodb.com/)
[![PM2](https://img.shields.io/badge/PM2-Managed-purple?logo=pm2)](https://pm2.keymetrics.io/)
[![License](https://img.shields.io/badge/License-Proprietary-red)]()

**PROSync** is a comprehensive workforce management and task tracking platform designed for enterprise teams. Built with Next.js 15, Express.js, and MongoDB.

---

## 📋 Table of Contents

- [Features](#-features)
- [Quick Start](#-quick-start)
- [Project Structure](#-project-structure)
- [Documentation](#-documentation)
- [Deployment](#-deployment)
- [Version Control](#-version-control)
- [Contributing](#-contributing)

---

## ✨ Features

| Category | Features |
|----------|----------|
| **Task Management** | Live scheduling, Task history, QC workflow, AI-powered assistance |
| **Employee Management** | Attendance, Timesheets, Leave management, Role-based access |
| **Client Management** | Client portals, Project grouping, Coordinator assignment |
| **Analytics** | Real-time dashboards, Performance reports, Error tracking |
| **Notifications** | Web Push, Email digests, Real-time WebSocket |
| **Admin Tools** | System monitoring, PM2 integration, User management |

---

## 🚀 Quick Start

### Prerequisites
- Node.js 20.x+
- MongoDB 6.x+
- PM2 (global install)

### Installation

```bash
# Clone the repository
git clone https://github.com/your-org/prosync.git
cd prosync

# Configure environment
cp pro-sync-backend-main/.env.example pro-sync-backend-main/.env
# Edit .env with your settings

# Install dependencies
cd pro-sync-backend-main && npm install
cd ../step-track-main && npm install

# Build projects
cd ../pro-sync-backend-main && npm run build
cd ../step-track-main && npm run build

# Start with PM2
cd ..
pm2 start ecosystem.config.js --env production
```

### One-Command Deploy
```bash
# Linux
chmod +x scripts/deploy.sh && ./scripts/deploy.sh

# Windows (PowerShell Admin)
.\scripts\deploy.ps1
```

---

## 📁 Project Structure

```
PROSync/
├── pro-sync-backend-main/    # Express.js API Backend
│   ├── src/                  # TypeScript source
│   │   ├── controller/       # Route handlers
│   │   ├── models/           # Mongoose schemas
│   │   ├── services/         # Business logic
│   │   ├── router/           # API routes
│   │   └── middleware/       # Auth, logging, security
│   ├── dist/                 # Compiled JavaScript
│   └── .env.example          # Environment template
│
├── step-track-main/          # Next.js 15 Frontend
│   ├── app/                  # App router pages
│   ├── components/           # Reusable components
│   ├── certificates/         # SSL certs
│   └── server.js             # Custom HTTPS server
│
├── scripts/                  # Deployment scripts
│   ├── deploy.sh             # Linux deployment
│   └── deploy.ps1            # Windows deployment
│
├── ecosystem.config.js       # PM2 configuration
├── DEPLOYMENT.md             # Deployment guide
├── SERVER_SETUP_CHECKLIST.md # New server setup
└── README.md                 # This file
```

---

## 📚 Documentation

| Document | Description |
|----------|-------------|
| [FEATURES.md](./FEATURES.md) | Full feature list |
| [INSTALL_GUIDE.md](./INSTALL_GUIDE.md) | Installation instructions |
| [USER_GUIDE.md](./USER_GUIDE.md) | End-user documentation |
| [DEPLOYMENT.md](./DEPLOYMENT.md) | Production deployment |
| [SERVER_SETUP_CHECKLIST.md](./SERVER_SETUP_CHECKLIST.md) | New server setup |
| [RELEASE_NOTES.md](./RELEASE_NOTES.md) | Version history |

---

## 🚢 Deployment

### Using PM2 (Recommended)

```bash
# Start all services
pm2 start ecosystem.config.js --env production

# View status
pm2 status

# View logs
pm2 logs

# Restart after updates
pm2 restart all
```

### Environment Variables

Create `.env` from template:
```bash
cp pro-sync-backend-main/.env.example pro-sync-backend-main/.env
```

**Required variables:**
- `DB_URI_PROD` - MongoDB connection string
- `JWT_SECRET` - Authentication secret
- `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` - Web Push keys

---

## 🏷️ Version Control

### Tagging Releases

```bash
# Create a version tag
git tag -a v5.1.0 -m "Release v5.1.0 - Firebase removal, Web Push"

# Push tags to remote
git push origin --tags

# View all tags
git tag -l
```

### Branching Strategy

| Branch | Purpose |
|--------|---------|
| `main` | Production-ready code |
| `develop` | Development integration |
| `feature/*` | New features |
| `hotfix/*` | Emergency fixes |

### Rollback to Previous Version

```bash
# View commit history
git log --oneline -10

# Rollback to specific commit
git checkout <commit-hash>

# Create a new branch from old version
git checkout -b rollback-v5.0.0 v5.0.0
```

---

## 🤝 Contributing

1. Fork the repository
2. Create your feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

---

## 📄 License

Proprietary - © 2024-2026 Stepron Technologies Pvt. Ltd.

---

## 🆘 Support

For support, contact the development team or raise an issue in the repository.
