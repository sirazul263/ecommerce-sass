FROM node:22-alpine AS base
RUN corepack enable && corepack prepare pnpm@latest --activate
WORKDIR /app

FROM base AS deps
COPY package.json pnpm-workspace.yaml* ./
COPY packages/shared-types/package.json ./packages/shared-types/
COPY apps/notification-service/package.json ./apps/notification-service/
RUN pnpm install --frozen-lockfile

FROM base AS builder
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN pnpm --filter @ecommerce/shared-types build
RUN pnpm --filter @ecommerce/notification-service build

FROM base AS runner
ENV NODE_ENV=production
WORKDIR /app/apps/notification-service
COPY --from=builder /app/apps/notification-service/dist ./dist
COPY --from=builder /app/apps/notification-service/node_modules ./node_modules
EXPOSE 3006
CMD ["node", "dist/main"]
