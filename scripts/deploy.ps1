# ========================================
# PROSync Deployment Script for Windows
# ========================================
# Usage: Run in PowerShell as Administrator
#   .\deploy.ps1
# ========================================

$ErrorActionPreference = "Stop"

Write-Host ""
Write-Host "╔══════════════════════════════════════════════════════════╗" -ForegroundColor Blue
Write-Host "║           PROSync Deployment Script v5.0                 ║" -ForegroundColor Blue
Write-Host "║                    Windows                               ║" -ForegroundColor Blue
Write-Host "╚══════════════════════════════════════════════════════════╝" -ForegroundColor Blue
Write-Host ""

# ========================================
# Pre-flight Checks
# ========================================
Write-Host "🔍 Running pre-flight checks..." -ForegroundColor Yellow

# Check Node.js
try {
    $nodeVersion = node -v
    $majorVersion = [int]($nodeVersion -replace 'v' -split '\.')[0]
    if ($majorVersion -lt 20) {
        Write-Host "❌ Node.js version must be 20.x or higher. Current: $nodeVersion" -ForegroundColor Red
        exit 1
    }
    Write-Host "✅ Node.js $nodeVersion" -ForegroundColor Green
} catch {
    Write-Host "❌ Node.js is not installed. Please install Node.js 20.x" -ForegroundColor Red
    exit 1
}

# Check npm
try {
    $npmVersion = npm -v
    Write-Host "✅ npm $npmVersion" -ForegroundColor Green
} catch {
    Write-Host "❌ npm is not installed" -ForegroundColor Red
    exit 1
}

# Check PM2
try {
    $pm2Version = pm2 -v
    Write-Host "✅ PM2 $pm2Version" -ForegroundColor Green
} catch {
    Write-Host "⚠️  PM2 not found. Installing globally..." -ForegroundColor Yellow
    npm install -g pm2
    Write-Host "✅ PM2 installed" -ForegroundColor Green
}

# ========================================
# Check Environment Files
# ========================================
Write-Host ""
Write-Host "📋 Checking environment files..." -ForegroundColor Yellow

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$rootDir = Split-Path -Parent $scriptDir

if (-not (Test-Path "$rootDir\pro-sync-backend-main\.env")) {
    Write-Host "❌ Backend .env file not found!" -ForegroundColor Red
    Write-Host "   Copy from: pro-sync-backend-main\.env.example" -ForegroundColor Yellow
    exit 1
}
Write-Host "✅ Backend .env exists" -ForegroundColor Green

if (-not (Test-Path "$rootDir\step-track-main\.env") -and -not (Test-Path "$rootDir\step-track-main\.env.local")) {
    Write-Host "⚠️  Frontend .env not found. Using defaults." -ForegroundColor Yellow
} else {
    Write-Host "✅ Frontend .env exists" -ForegroundColor Green
}

# Check SSL certificates
if (-not (Test-Path "$rootDir\step-track-main\certificates\localhost+3.pem")) {
    Write-Host "⚠️  SSL certificates not found. Frontend HTTPS may not work." -ForegroundColor Yellow
} else {
    Write-Host "✅ SSL certificates found" -ForegroundColor Green
}

# ========================================
# Create logs directory
# ========================================
Write-Host ""
Write-Host "📁 Setting up directories..." -ForegroundColor Yellow
New-Item -ItemType Directory -Force -Path "$rootDir\logs" | Out-Null
Write-Host "✅ Logs directory ready" -ForegroundColor Green

# ========================================
# Install Dependencies
# ========================================
Write-Host ""
Write-Host "📦 Installing dependencies..." -ForegroundColor Yellow

Write-Host "   Installing backend dependencies..." -ForegroundColor Cyan
Set-Location "$rootDir\pro-sync-backend-main"
npm install --production=false
Write-Host "✅ Backend dependencies installed" -ForegroundColor Green

Write-Host "   Installing frontend dependencies..." -ForegroundColor Cyan
Set-Location "$rootDir\step-track-main"
npm install --production=false
Write-Host "✅ Frontend dependencies installed" -ForegroundColor Green

# ========================================
# Build Projects
# ========================================
Write-Host ""
Write-Host "🔨 Building projects..." -ForegroundColor Yellow

Write-Host "   Building backend..." -ForegroundColor Cyan
Set-Location "$rootDir\pro-sync-backend-main"
npm run build
Write-Host "✅ Backend built successfully" -ForegroundColor Green

Write-Host "   Building frontend..." -ForegroundColor Cyan
Set-Location "$rootDir\step-track-main"
npm run build
Write-Host "✅ Frontend built successfully" -ForegroundColor Green

# ========================================
# Start with PM2
# ========================================
Write-Host ""
Write-Host "🚀 Starting services with PM2..." -ForegroundColor Yellow

Set-Location $rootDir

# Stop existing processes if any
pm2 delete prosync-api prosync-frontend 2>$null

# Start with unified config
pm2 start ecosystem.config.js --env production

# Save PM2 configuration
pm2 save

# ========================================
# Final Status
# ========================================
Write-Host ""
Write-Host "╔══════════════════════════════════════════════════════════╗" -ForegroundColor Green
Write-Host "║           🎉 Deployment Complete!                        ║" -ForegroundColor Green
Write-Host "╚══════════════════════════════════════════════════════════╝" -ForegroundColor Green
Write-Host ""

Write-Host "📊 PM2 Status:" -ForegroundColor Cyan
pm2 status

Write-Host ""
Write-Host "📍 Access Points:" -ForegroundColor Cyan
Write-Host "   Frontend: https://localhost:443 (or your domain)"
Write-Host "   Backend:  http://localhost:8080"
Write-Host ""
Write-Host "📝 Useful Commands:" -ForegroundColor Cyan
Write-Host "   pm2 status          - View running services"
Write-Host "   pm2 logs            - View logs"
Write-Host "   pm2 monit           - Real-time monitoring"
Write-Host "   pm2 restart all     - Restart all services"
Write-Host ""
