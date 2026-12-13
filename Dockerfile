FROM node:22-alpine AS base
WORKDIR /app

FROM base AS deps
COPY package.json package-lock.json* ./
RUN npm ci

FROM base AS builder
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build && npm prune --omit=dev

FROM base AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3000
ENV HOSTNAME=0.0.0.0
ENV SQLITE_DB_PATH=/app/data/sqlite/kawaljalur.db
ENV MAGMA_TOKEN_PATH=/app/secrets/token.json

RUN addgroup --system --gid 1001 nodejs && adduser --system --uid 1001 nextjs

COPY --from=builder /app/public ./public
COPY --from=builder /app/.next ./.next
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/package.json ./package.json
COPY --from=builder /app/next.config.mjs ./next.config.mjs
COPY --from=builder /app/data/corridors ./data/corridors
COPY --from=builder /app/data/snapshot ./data/snapshot
COPY --from=builder /app/data/cache-seed ./data/cache-seed

RUN mkdir -p /app/data/sqlite /app/secrets && chown -R nextjs:nodejs /app/data /app/secrets

USER nextjs
EXPOSE 3000

CMD ["npm", "run", "start"]
