# WhatsApp Scholar Bot — Oracle Cloud Free Deployment Guide

## Step 1: Create Oracle Cloud Account
1. Go to **https://cloud.oracle.com/sign-up**
2. Sign up (credit card required for verification but **you will NOT be charged**)
3. Select the **Always Free** tier

## Step 2: Create a Free VM
1. Go to **Compute → Instances → Create Instance**
2. Settings:
   - **Name:** `whatsapp-bot`
   - **Image:** Ubuntu 22.04 (or 24.04)
   - **Shape:** VM.Standard.A1.Flex (ARM) → **1 OCPU, 6 GB RAM** (free)
   - **Boot volume:** 50 GB (free)
3. **Download the SSH key** when prompted (you'll need it)
4. Click **Create**

## Step 3: Connect to Your Server
```bash
# From your Mac terminal:
ssh -i ~/Downloads/ssh-key.key ubuntu@<YOUR_SERVER_IP>
```

## Step 4: Install Dependencies on the Server
```bash
# Update system
sudo apt update && sudo apt upgrade -y

# Install Node.js 20
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs

# Install Chromium (for Puppeteer/whatsapp-web.js)
sudo apt install -y chromium-browser

# Install PM2 (process manager — keeps bot alive forever)
sudo npm install -g pm2
```

## Step 5: Upload Your Bot Code
```bash
# Option A: Clone from GitHub (if you push your code)
git clone https://github.com/YOUR_USERNAME/whatsapp-uni-bot.git
cd whatsapp-uni-bot

# Option B: Copy from your Mac using SCP
# (Run this FROM your Mac, not the server)
scp -i ~/Downloads/ssh-key.key -r /Users/apple/antigravity/whatsapp-uni-bot ubuntu@<SERVER_IP>:~/
```

## Step 6: Set Up Environment
```bash
cd ~/whatsapp-uni-bot
npm install --legacy-peer-deps

# Create .env file with your API keys
nano .env
# (Paste all your API keys from your local .env file)
```

## Step 7: First Run — Scan QR Code
```bash
# Set Puppeteer to use system Chromium
export PUPPETEER_EXECUTABLE_PATH=/usr/bin/chromium-browser

# Run the bot - the QR code will appear in terminal
node index.js
```
**Scan the QR code with your WhatsApp app** (WhatsApp → Linked Devices → Link a Device)

Once it shows `WhatsApp Client is ready!`, press **Ctrl+C** to stop it.

## Step 8: Run Forever with PM2
```bash
# Start with PM2 (auto-restarts on crash, survives reboots)
PUPPETEER_EXECUTABLE_PATH=/usr/bin/chromium-browser pm2 start index.js --name "whatsapp-bot"

# Save PM2 config so it starts on server reboot
pm2 save
pm2 startup
# (Run the command it gives you)

# Check logs anytime:
pm2 logs whatsapp-bot

# Check status:
pm2 status
```

## You're Done! 🎉
The bot now runs 24/7 on Oracle's free server. Even if you shut down your Mac, the bot stays alive.

### Useful PM2 Commands
```bash
pm2 restart whatsapp-bot    # Restart the bot
pm2 stop whatsapp-bot       # Stop the bot
pm2 logs whatsapp-bot       # View live logs
pm2 monit                   # Monitor CPU/memory
```

### If WhatsApp Session Expires
If the bot gets disconnected, SSH into the server and:
```bash
pm2 stop whatsapp-bot
rm -rf .wwebjs_auth
node index.js               # Scan QR again
# After "ready!", Ctrl+C then:
pm2 start whatsapp-bot
```
