# 🖥️ Server Setup Checklist for PROSync

Use this checklist when setting up a new Ubuntu 22.04 server.

---

## 1. System Preparation

- [ ] **Update system packages**
  ```bash
  sudo apt update && sudo apt upgrade -y
  ```

- [ ] **Install essential tools**
  ```bash
  sudo apt install -y curl wget git build-essential
  ```

---

## 2. Install Node.js 20.x

```bash
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs
node -v  # Verify: v20.x.x
npm -v   # Verify: 10.x.x
```

---

## 3. Install PM2

```bash
sudo npm install -g pm2
pm2 -v  # Verify installation
```

---

## 4. Install MongoDB (Local Option)

```bash
# Import MongoDB GPG key
curl -fsSL https://www.mongodb.org/static/pgp/server-7.0.asc | \
   sudo gpg -o /usr/share/keyrings/mongodb-server-7.0.gpg --dearmor

# Add repository
echo "deb [ arch=amd64,arm64 signed-by=/usr/share/keyrings/mongodb-server-7.0.gpg ] https://repo.mongodb.org/apt/ubuntu jammy/mongodb-org/7.0 multiverse" | \
   sudo tee /etc/apt/sources.list.d/mongodb-org-7.0.list

# Install
sudo apt update
sudo apt install -y mongodb-org

# Start and enable
sudo systemctl start mongod
sudo systemctl enable mongod
sudo systemctl status mongod  # Verify running
```

**Or use MongoDB Atlas** (cloud-hosted - no local install needed).

---

## 5. Clone Project

```bash
cd /home/$USER
git clone <your-repo-url> PROSync
cd PROSync
```

---

## 6. Configure Environment

```bash
cp pro-sync-backend-main/.env.example pro-sync-backend-main/.env
nano pro-sync-backend-main/.env
```

**Required settings to update:**
- [ ] `DB_URI_PROD` - MongoDB connection string
- [ ] `JWT_SECRET` - Strong random string
- [ ] `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` - Generate at vapidkeys.com
- [ ] `SMTP_*` - Email server settings

---

## 7. SSL Certificates

**Option A: Self-signed (Development/Testing)**
```bash
# Install mkcert
sudo apt install libnss3-tools
curl -JLO "https://dl.filippo.io/mkcert/latest?for=linux/amd64"
chmod +x mkcert-*
sudo mv mkcert-* /usr/local/bin/mkcert

# Generate certificates
cd step-track-main/certificates
mkcert localhost 127.0.0.1
mv localhost+1.pem localhost+3.pem
mv localhost+1-key.pem localhost+3-key.pem
```

**Option B: Let's Encrypt (Production)**
```bash
sudo apt install certbot
sudo certbot certonly --standalone -d yourdomain.com
# Copy certificates to step-track-main/certificates/
```

---

## 8. Run Deployment Script

```bash
chmod +x scripts/deploy.sh
./scripts/deploy.sh
```

---

## 9. Verify Deployment

- [ ] `pm2 status` shows both apps "online"
- [ ] Backend: `curl http://localhost:8080/health` returns OK
- [ ] Frontend: Access `https://<server-ip>:443` in browser

---

## 10. Configure Firewall (Optional)

```bash
sudo ufw allow 22     # SSH
sudo ufw allow 80     # HTTP
sudo ufw allow 443    # HTTPS
sudo ufw allow 8080   # Backend API
sudo ufw enable
```

---

## 11. Setup PM2 Auto-Startup

```bash
pm2 startup
# Copy and run the command it outputs
pm2 save
```

---

## ✅ Post-Deployment Verification

| Check | Command |
|-------|---------|
| PM2 running | `pm2 status` |
| Backend health | `curl -s http://localhost:8080/health` |
| MongoDB connected | Check backend logs: `pm2 logs prosync-api` |
| Frontend accessible | Browser: `https://your-ip:443` |

---

## 📞 Common Issues

| Issue | Solution |
|-------|----------|
| Port 443 permission denied | Run with `sudo` or use port 3000 |
| MongoDB connection failed | Check `mongod` status and `.env` URI |
| Certificate errors | Regenerate SSL certs |
| PM2 not starting on reboot | Re-run `pm2 startup` and `pm2 save` |
