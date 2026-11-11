# Build stage: full dependencies, builds the web app.
FROM node:22-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

# Final stage: production dependencies only, runs as the unprivileged "node" user.
FROM node:22-slim
ENV NODE_ENV=production \
    EXAMCOMMONS_HOST=0.0.0.0 \
    EXAMCOMMONS_PORT=5317 \
    EXAMCOMMONS_PACKS_DIR=/app/packs \
    EXAMCOMMONS_DATA_DIR=/data
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY server ./server
COPY shared ./shared
COPY packs ./packs
COPY --from=build /app/dist ./dist
RUN mkdir -p /data /packs && chown node:node /data /packs
USER node
EXPOSE 5317
CMD ["npx", "tsx", "server/index.ts"]
