# Everything we run, one image each: `docker build --target api .`, and `worker`, `gate` and `web` likewise.
# The folders stay as they are in the repository, because Node runs packages/shared as TypeScript and refuses to do that inside node_modules.
FROM node:24.20.0-slim@sha256:ba849c60be29959425b8734d57b8b4b7d56f98edd9504c9af091d5281095a71e AS node

FROM node AS packages
WORKDIR /app
RUN corepack enable pnpm
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
# Nothing we run needs the install scripts of its packages, so none gets to run here
RUN pnpm fetch --ignore-scripts && rm -rf node_modules

FROM packages AS build
COPY . .
RUN pnpm install --frozen-lockfile --offline --ignore-scripts

FROM build AS api-build
RUN pnpm --filter @kataar/api build

# Fetches our fonts from Google
FROM build AS web-build
RUN pnpm --filter @kataar/web build && rm -rf apps/web/.next/cache

FROM packages AS api-packages
COPY . .
RUN pnpm install --frozen-lockfile --offline --ignore-scripts --prod --filter '@kataar/api...'

FROM packages AS gate-packages
COPY . .
RUN pnpm install --frozen-lockfile --offline --ignore-scripts --prod --filter '@kataar/gate...'

FROM packages AS web-packages
COPY . .
RUN pnpm install --frozen-lockfile --offline --ignore-scripts --prod --filter '@kataar/web...'

FROM node AS runtime
ENV NODE_ENV=production

# Also brings the database up to date, before a deploy: `node scripts/migrate.ts`
FROM runtime AS api
WORKDIR /app/apps/api
COPY --from=api-packages /app/node_modules /app/node_modules
COPY --from=api-packages /app/apps/api/node_modules ./node_modules
COPY packages/shared/package.json /app/packages/shared/
COPY packages/shared/src /app/packages/shared/src
COPY apps/api/package.json ./
COPY apps/api/scripts ./scripts
COPY apps/api/drizzle ./drizzle
COPY --from=api-build /app/apps/api/dist ./dist
USER node
CMD ["node", "--import", "./dist/instrumentation.js", "dist/main.js"]

FROM api AS worker
USER root
RUN apt-get update && apt-get install --yes --no-install-recommends ffmpeg && rm -rf /var/lib/apt/lists/*
USER node
CMD ["node", "--import", "./dist/instrumentation.js", "dist/worker.js"]

FROM runtime AS gate
WORKDIR /app/apps/gate
COPY --from=gate-packages /app/node_modules /app/node_modules
COPY --from=gate-packages /app/apps/gate/node_modules ./node_modules
COPY packages/shared/package.json /app/packages/shared/
COPY packages/shared/src /app/packages/shared/src
COPY apps/gate/package.json ./
COPY apps/gate/src ./src
USER node
CMD ["node", "src/main.ts"]

FROM runtime AS web
WORKDIR /app/apps/web
COPY --from=web-packages /app/node_modules /app/node_modules
COPY --from=web-packages /app/apps/web/node_modules ./node_modules
COPY packages/shared/package.json /app/packages/shared/
COPY packages/shared/src /app/packages/shared/src
COPY apps/web/package.json apps/web/next.config.ts ./
COPY --from=web-build /app/apps/web/.next ./.next
USER node
CMD ["node", "node_modules/next/dist/bin/next", "start", "--port", "3100"]
