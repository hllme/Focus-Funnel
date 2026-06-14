FROM node:22-alpine

WORKDIR /app

# Install dependencies first so this layer caches across code changes.
COPY package.json ./
RUN npm install --omit=dev

# App source.
COPY server.js schema.sql index.html favicon.svg favicon.ico favicon-16.png favicon-32.png apple-touch-icon.png ./

ENV PORT=3000
EXPOSE 3000

CMD ["node", "server.js"]
