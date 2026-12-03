# syntax=docker/dockerfile:1
# vCraft web image for Cloud Run (Next.js standalone output).
# NEXT_PUBLIC_* and API_INTERNAL_URL are baked in at build time: build one image per environment.
FROM node:22-bookworm-slim AS build
WORKDIR /app
ARG API_INTERNAL_URL=http://localhost:3001
ARG NEXT_PUBLIC_APP_URL=http://localhost:3000
ARG NEXT_PUBLIC_ADMIN_URL=http://localhost:3000/admin
ARG NEXT_PUBLIC_ADMIN_HOST=
ENV API_INTERNAL_URL=$API_INTERNAL_URL \
    NEXT_PUBLIC_APP_URL=$NEXT_PUBLIC_APP_URL \
    NEXT_PUBLIC_ADMIN_URL=$NEXT_PUBLIC_ADMIN_URL \
    NEXT_PUBLIC_ADMIN_HOST=$NEXT_PUBLIC_ADMIN_HOST \
    NEXT_TELEMETRY_DISABLED=1
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build

FROM node:22-bookworm-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=8080 \
    HOSTNAME=0.0.0.0
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
# Standalone output leaves out public/ (icon, brand logos, images); copy it next to server.js.
COPY --from=build --chown=node:node /app/public ./public
USER node
EXPOSE 8080
CMD ["node", "server.js"]
