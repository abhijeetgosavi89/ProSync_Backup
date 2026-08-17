# 🛠️ PROSync Installation Guide

This guide will help you set up PROSync on your local machine or server.

## 📋 Prerequisites

Before you begin, ensure you have the following installed:
- **Node.js**: Version 20.x or higher
- **npm**: (Comes with Node.js)
- **MongoDB**: Local installation or a MongoDB Atlas connection string
- **Git**: For version control

---

## 🚀 Quick Start (Local Development)

### 1. Clone the Repository
```bash
git clone <your-repo-url>
cd PROSync
```

### 2. Backend Setup
The backend handles the API, database connections, and business logic.

1. Navigate to the backend directory:
   ```bash
   cd pro-sync-backend-main
   ```
2. Install dependencies:
   ```bash
   npm install
   ```
3. Configure Environment Variables:
   Create a `.env` file in the `pro-sync-backend-main` directory with the following content (adjust as needed):
   ```env
   PORT=8080
   DB_URI_PROD="mongodb://127.0.0.1:27017/prosync"
   # Add other required keys from example.env or documentation
   ```
4. Build the project:
   ```bash
   npm run build
   ```
5. Start the server:
   ```bash
   npm run start:dev
   ```
   The backend should now be running on `http://localhost:8080`.

### 3. Frontend Setup
The frontend is built with Next.js.

1. Open a new terminal and navigate to the frontend directory:
   ```bash
   cd step-track-main
   ```
2. Install dependencies:
   ```bash
   npm install
   ```
3. Configure Environment Variables:
   Create a `.env.local` or `.env` file if required.
4. Build the project:
   ```bash
   npm run build
   ```
5. Start the application:
   ```bash
   npm run start
   ```
   The frontend should now be running on `http://localhost:3000` (or `https://localhost:443` if configured for SSL).

---

## 🌍 Production Deployment

For production, we recommend using **PM2** to manage processes.

### 1. Install PM2 Globaly
```bash
npm install pm2 -g
```

### 2. Start Services with PM2

**Backend:**
```bash
cd pro-sync-backend-main
npm run build
pm2 start ecosystem.config.js
```

**Frontend:**
```bash
cd step-track-main
npm run build
pm2 start ecosystem.config.js
```

### 3. Monitoring
Use the following commands to monitor your application:
- `pm2 status`: View running services
- `pm2 logs`: View logs
- `pm2 monit`: Real-time monitoring dashboard

---

## 🔧 troubleshooting

- **MongoDB Connection Error**: Ensure MongoDB is running and the `DB_URI` in `.env` is correct.
- **Port Conflicts**: If ports 8080 or 3000 are in use, update the `.env` file and restart.
- **Permission Issues**: Ensure you have read/write permissions for the project directories.
