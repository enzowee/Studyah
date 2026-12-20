FROM node:24-slim AS ui
WORKDIR /ui
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:24-slim
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev && mkdir -p /data && chown node:node /data
COPY server/ ./server/
COPY shared/ ./shared/
COPY --from=ui /ui/dist ./dist
ENV NODE_ENV=production HOST=0.0.0.0 DB_PATH=/data/accounts.sqlite
USER node
EXPOSE 8000
CMD ["node","server/server.mjs"]
