# The base image is pinned by digest (the multi-arch index of node:22-slim, Node 22 LTS).
# Dependabot proposes digest bumps. Dependency install scripts never run: --ignore-scripts.
# Build stage: full dependencies, builds the web app.
FROM node:22-slim@sha256:18052396bf1d0c6e0a8c58181b5c1457da19409efbd5032a3f4d86974e74d13c AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts
COPY . .
RUN npm run build

# Final stage: production dependencies only, runs as the unprivileged "node" user.
FROM node:22-slim@sha256:18052396bf1d0c6e0a8c58181b5c1457da19409efbd5032a3f4d86974e74d13c
ENV NODE_ENV=production \
    EXAMCOMMONS_HOST=0.0.0.0 \
    EXAMCOMMONS_PORT=5317 \
    EXAMCOMMONS_PACKS_DIR=/app/packs \
    EXAMCOMMONS_DATA_DIR=/data
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force
COPY server ./server
COPY shared ./shared
COPY packs ./packs
COPY --from=build /app/dist ./dist
RUN mkdir -p /data /packs && chown node:node /data /packs
USER node
EXPOSE 5317
CMD ["npx", "tsx", "server/index.ts"]
