FROM node:20-alpine

WORKDIR /app

# 1. Copy your REAL package.json from your computer into the container
COPY package*.json ./

# 2. Install dependencies directly from your real file
RUN npm ci --only=production

# 3. Copy your backend script
COPY backend.js ./

CMD ["node", "backend.js"]