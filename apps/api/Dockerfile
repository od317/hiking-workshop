# ── Stage 1: Install & Build ─────────────────────────────────
FROM node:24-bookworm-slim AS builder

WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends \
    openssl ca-certificates python3 make g++ \
  && rm -rf /var/lib/apt/lists/*

RUN npm install -g pnpm@12.23.0

# Copy workspace manifests + API package.json only (skips apps/mobile)
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml ./
COPY apps/api/package.json ./apps/api/package.json

# Install only API dependencies (hoisted into /app/node_modules)
RUN pnpm --filter api install

# Copy API source and Prisma schema/migrations
COPY apps/api ./apps/api

WORKDIR /app/apps/api

# Dummy URL so prisma.config.ts doesn't complain during build-time generation
RUN DATABASE_URL="postgresql://dummy:dummy@localhost:5432/dummy" \
    pnpm exec prisma generate \
 && pnpm run build

# ── Stage 2: Production Runtime ──────────────────────────────
FROM node:24-bookworm-slim AS runner

WORKDIR /app/apps/api

ENV NODE_ENV=production
ENV PORT=3000
ENV PUPPETEER_SKIP_DOWNLOAD=true
ENV PUPPETEER_EXECUTABLE_PATH=/usr/bin/chromium

# System Chromium + OpenSSL (Prisma) + Noto Arabic + Cairo (falls back gracefully if unavailable)
RUN apt-get update && apt-get install -y --no-install-recommends \
    chromium \
    openssl \
    ca-certificates \
    curl \
    fontconfig \
    fonts-noto-core \
    fonts-liberation \
  && mkdir -p /usr/local/share/fonts/cairo \
  && (curl -fsSL -o /usr/local/share/fonts/cairo/Cairo-Regular.ttf \
       "https://github.com/google/fonts/raw/main/ofl/cairo/static/Cairo-Regular.ttf" \
      && curl -fsSL -o /usr/local/share/fonts/cairo/Cairo-Bold.ttf \
       "https://github.com/google/fonts/raw/main/ofl/cairo/static/Cairo-Bold.ttf" \
      || curl -fsSL -o /usr/local/share/fonts/cairo/Cairo.ttf \
       "https://github.com/google/fonts/raw/main/ofl/cairo/Cairo%5Bslnt%2Cwght%5D.ttf" \
      || echo "Cairo font download skipped; using fonts-noto-core for Arabic") \
  && fc-cache -f \
  && rm -rf /var/lib/apt/lists/*

RUN npm install -g pnpm@10

# Copy hoisted workspace dependencies (keeps prisma CLI + tsx available for migrations/create-user)
COPY --from=builder /app/package.json /app/pnpm-workspace.yaml /app/
COPY --from=builder /app/node_modules /app/node_modules
COPY --from=builder /app/apps/api/package.json ./package.json
COPY --from=builder /app/apps/api/prisma ./prisma
COPY --from=builder /app/apps/api/prisma.config.ts ./prisma.config.ts
COPY --from=builder /app/apps/api/dist ./dist
COPY --from=builder /app/apps/api/src/scripts ./src/scripts

RUN mkdir -p /app/apps/api/uploads

EXPOSE 3000

# Apply pending migrations safely, then start NestJS
CMD ["sh", "-c", "pnpm exec prisma migrate deploy && node dist/main"]
