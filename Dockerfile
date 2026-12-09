FROM node:24-bookworm-slim
WORKDIR /app
COPY --chown=node:node package*.json ./
RUN --mount=type=cache,id=fimo-npm,target=/root/.npm npm ci --prefer-offline --no-audit
COPY --chown=node:node . .
ARG API_INTERNAL_URL=http://api:3001
ENV API_INTERNAL_URL=$API_INTERNAL_URL NEXT_TELEMETRY_DISABLED=1
RUN npm run build:api && npm run build:web
USER node
