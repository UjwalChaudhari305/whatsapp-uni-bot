FROM node:20-slim

# Install Chromium dependencies for Puppeteer (whatsapp-web.js)
RUN apt-get update && apt-get install -y \
    chromium \
    fonts-ipafont-gothic fonts-wqy-zenhei fonts-thai-tlwg fonts-kacst fonts-freefont-ttf \
    --no-install-recommends && rm -rf /var/lib/apt/lists/*

# Tell Puppeteer to use system Chromium
ENV PUPPETEER_SKIP_CHROMIUM_DOWNLOAD=true
ENV PUPPETEER_EXECUTABLE_PATH=/usr/bin/chromium

WORKDIR /app

# Copy package files first (better Docker cache)
COPY package*.json ./
RUN npm install --legacy-peer-deps

# Copy app code
COPY . .

# Create persistent dirs
RUN mkdir -p logs .wwebjs_auth .wwebjs_cache

CMD ["node", "index.js"]
