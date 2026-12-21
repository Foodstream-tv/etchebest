# Build stage
FROM node:22-alpine AS builder

WORKDIR /app

# npm and package-lock.json, like the CI and Dependabot: one lockfile, the versions that were tested.
COPY package.json package-lock.json ./

RUN npm ci

COPY . .

ARG NEXT_PUBLIC_API_BASE_URL=http://localhost:3000/api
ENV NEXT_PUBLIC_API_BASE_URL=$NEXT_PUBLIC_API_BASE_URL
# "true" shows the live player on /watch (off: a running live is joined, not watched).
ARG NEXT_PUBLIC_LIVE_VIEWER=false
ENV NEXT_PUBLIC_LIVE_VIEWER=$NEXT_PUBLIC_LIVE_VIEWER

RUN npm run build && mkdir -p /app/public \
    # The server only needs the runtime dependencies: the build tools (TypeScript, ESLint, Tailwind...) stay here.
    && npm prune --omit=dev

FROM node:22-alpine

WORKDIR /app

RUN addgroup -S nodejs && adduser -S nextjs -G nodejs

# Owned by the server's user as they are copied: a "RUN chown -R" afterwards duplicated every file in a new
# layer (700 MB).
COPY --from=builder --chown=nextjs:nodejs /app/node_modules ./node_modules
COPY --from=builder --chown=nextjs:nodejs /app/.next ./.next
COPY --from=builder --chown=nextjs:nodejs /app/package*.json ./
COPY --from=builder --chown=nextjs:nodejs /app/next.config.ts ./
COPY --from=builder --chown=nextjs:nodejs /app/public ./public

USER nextjs

EXPOSE 3000

CMD ["npm", "start"]
