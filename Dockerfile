FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
RUN --mount=type=cache,target=/root/.npm npm ci --prefer-offline --include=dev --no-audit --no-fund
COPY tsconfig.json ./
COPY apps/ apps/
COPY tests/ tests/
RUN --mount=type=cache,target=/root/.npm npm run build && npm prune --prefer-offline --omit=dev --no-audit --no-fund

FROM node:24-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production PORT=10000
COPY --from=build --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/package.json ./
COPY --from=build --chown=node:node /app/apps/api ./apps/api
COPY --from=build --chown=node:node /app/apps/web/dist ./apps/web/dist
USER node
EXPOSE 10000
CMD ["node", "--import", "tsx", "apps/api/server.ts"]
