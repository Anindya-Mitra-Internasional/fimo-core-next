FROM node:24-bookworm-slim

RUN apt-get update \
    && apt-get upgrade -y --no-install-recommends \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY --chown=node:node package*.json ./
RUN --mount=type=cache,id=fimo-npm,target=/root/.npm npm ci --prefer-offline --no-audit
COPY --chown=node:node . .
ARG API_INTERNAL_URL=http://api:3001
ENV API_INTERNAL_URL=$API_INTERNAL_URL NEXT_TELEMETRY_DISABLED=1
RUN npm run build:api && npm run build:web

# npm is needed for build, not production runtime.
RUN rm -rf /usr/local/lib/node_modules/npm \
    && rm -f /usr/local/bin/npm /usr/local/bin/npx \
    && ! command -v npm \
    && ! command -v npx \
    && test -f /app/dist/api/main.js \
    && test -f /app/node_modules/next/dist/bin/next

USER node
