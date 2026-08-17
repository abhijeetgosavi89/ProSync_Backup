#!/bin/bash
# ========================================
# PROSync Deployment Script for Linux (Ubuntu 22.04)
# ========================================
# Usage: chmod +x deploy.sh && ./deploy.sh
# ========================================

set -e  # Exit on any error

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

echo -e "${BLUE}"
echo "╔══════════════════════════════════════════════════════════╗"
echo "║           PROSync Deployment Script v5.0                 ║"
echo "║                    Linux (Ubuntu 22.04)                  ║"
echo "╚══════════════════════════════════════════════════════════╝"
echo -e "${NC}"

# ========================================
# Pre-flight Checks
# ========================================
echo -e "${YELLOW}🔍 Running pre-flight checks...${NC}"

# Check Node.js
if ! command -v node &> /dev/null; then
    echo -e "${RED}❌ Node.js is not installed. Please install Node.js 20.x${NC}"
    exit 1
fi

NODE_VERSION=$(node -v | cut -d'v' -f2 | cut -d'.' -f1)
if [ "$NODE_VERSION" -lt 20 ]; then
    echo -e "${RED}❌ Node.js version must be 20.x or higher. Current: $(node -v)${NC}"
    exit 1
fi
echo -e "${GREEN}✅ Node.js $(node -v)${NC}"

# Check npm
if ! command -v npm &> /dev/null; then
    echo -e "${RED}❌ npm is not installed${NC}"
    exit 1
fi
echo -e "${GREEN}✅ npm $(npm -v)${NC}"

# Check PM2
if ! command -v pm2 &> /dev/null; then
    echo -e "${YELLOW}⚠️  PM2 not found. Installing globally...${NC}"
    npm install -g pm2
fi
echo -e "${GREEN}✅ PM2 $(pm2 -v)${NC}"

# Check MongoDB
if ! command -v mongod &> /dev/null; then
    echo -e "${YELLOW}⚠️  MongoDB not detected locally. Ensure MongoDB is running (local or Atlas).${NC}"
else
    echo -e "${GREEN}✅ MongoDB detected${NC}"
fi

# ========================================
# Check Environment Files
# ========================================
echo ""
echo -e "${YELLOW}📋 Checking environment files...${NC}"

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

if [ ! -f "$SCRIPT_DIR/pro-sync-backend-main/.env" ]; then
    echo -e "${RED}❌ Backend .env file not found!${NC}"
    echo -e "${YELLOW}   Copy from: pro-sync-backend-main/.env.example${NC}"
    echo -e "${YELLOW}   Command: cp pro-sync-backend-main/.env.example pro-sync-backend-main/.env${NC}"
    exit 1
fi
echo -e "${GREEN}✅ Backend .env exists${NC}"

if [ ! -f "$SCRIPT_DIR/step-track-main/.env" ] && [ ! -f "$SCRIPT_DIR/step-track-main/.env.local" ]; then
    echo -e "${YELLOW}⚠️  Frontend .env not found. Using defaults.${NC}"
else
    echo -e "${GREEN}✅ Frontend .env exists${NC}"
fi

# Check SSL certificates
if [ ! -f "$SCRIPT_DIR/step-track-main/certificates/localhost+3.pem" ]; then
    echo -e "${YELLOW}⚠️  SSL certificates not found. Frontend HTTPS may not work.${NC}"
    echo -e "${YELLOW}   Generate with: mkcert localhost${NC}"
else
    echo -e "${GREEN}✅ SSL certificates found${NC}"
fi

# ========================================
# Create logs directory
# ========================================
echo ""
echo -e "${YELLOW}📁 Setting up directories...${NC}"
mkdir -p "$SCRIPT_DIR/logs"
echo -e "${GREEN}✅ Logs directory ready${NC}"

# ========================================
# Install Dependencies
# ========================================
echo ""
echo -e "${YELLOW}📦 Installing dependencies...${NC}"

echo -e "${BLUE}   Installing backend dependencies...${NC}"
cd "$SCRIPT_DIR/pro-sync-backend-main"
npm install --production=false
echo -e "${GREEN}✅ Backend dependencies installed${NC}"

echo -e "${BLUE}   Installing frontend dependencies...${NC}"
cd "$SCRIPT_DIR/step-track-main"
npm install --production=false
echo -e "${GREEN}✅ Frontend dependencies installed${NC}"

# ========================================
# Build Projects
# ========================================
echo ""
echo -e "${YELLOW}🔨 Building projects...${NC}"

echo -e "${BLUE}   Building backend...${NC}"
cd "$SCRIPT_DIR/pro-sync-backend-main"
npm run build
echo -e "${GREEN}✅ Backend built successfully${NC}"

echo -e "${BLUE}   Building frontend...${NC}"
cd "$SCRIPT_DIR/step-track-main"
npm run build
echo -e "${GREEN}✅ Frontend built successfully${NC}"

# ========================================
# Start with PM2
# ========================================
echo ""
echo -e "${YELLOW}🚀 Starting services with PM2...${NC}"

cd "$SCRIPT_DIR"

# Stop existing processes if any
pm2 delete prosync-api prosync-frontend 2>/dev/null || true

# Start with unified config
pm2 start ecosystem.config.js --env production

# Save PM2 configuration
pm2 save

# Setup PM2 startup (for auto-restart on reboot)
echo ""
echo -e "${YELLOW}🔄 Setting up PM2 startup script...${NC}"
pm2 startup systemd -u $USER --hp $HOME || true

# ========================================
# Final Status
# ========================================
echo ""
echo -e "${GREEN}"
echo "╔══════════════════════════════════════════════════════════╗"
echo "║           🎉 Deployment Complete!                        ║"
echo "╚══════════════════════════════════════════════════════════╝"
echo -e "${NC}"

echo ""
echo -e "${BLUE}📊 PM2 Status:${NC}"
pm2 status

echo ""
echo -e "${BLUE}📍 Access Points:${NC}"
echo -e "   Frontend: https://localhost:443 (or your domain)"
echo -e "   Backend:  http://localhost:8080"
echo ""
echo -e "${BLUE}📝 Useful Commands:${NC}"
echo -e "   pm2 status          - View running services"
echo -e "   pm2 logs            - View logs"
echo -e "   pm2 monit           - Real-time monitoring"
echo -e "   pm2 restart all     - Restart all services"
echo ""
