FROM node:24.20.0-bookworm-slim AS base
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates postgresql-client && rm -rf /var/lib/apt/lists/* && npm i -g pnpm@12.27.0
FROM base AS compile
COPY . .
RUN cp ignore.rules .dockerignore
RUN pnpm install --frozen-lockfile
RUN PLATFORM_DATABASE_URL=postgresql://localhost/platform SCHOOL_DATABASE_URL=postgresql://localhost/school pnpm db:generate
RUN pnpm --filter @smart-school/database-clients build && pnpm --filter @smart-school/reporting build && pnpm --filter @smart-school/api build && pnpm --filter @smart-school/worker build
RUN pnpm --filter @smart-school/api --filter @smart-school/worker run lint && pnpm --filter @smart-school/api --filter @smart-school/worker run test
RUN test -s apps/api/dist/main.js && test -s apps/worker/dist/main.js
FROM base AS tools
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
FROM base AS runtime
COPY --from=tools /app/node_modules /tools/node_modules
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json apps/api/
COPY apps/worker/package.json apps/worker/
COPY packages/secret-store packages/secret-store
COPY packages/reporting/package.json packages/reporting/
COPY packages/database-clients/package.json packages/database-clients/
RUN pnpm install --prod --frozen-lockfile
COPY prisma.*.config.ts ./
RUN ln -s /tools/node_modules/prisma node_modules/prisma && ln -s /tools/node_modules/dotenv node_modules/dotenv
COPY database database
COPY --from=compile /app/packages/database-clients/dist packages/database-clients/dist
COPY --from=compile /app/packages/reporting/dist packages/reporting/dist
COPY --from=compile /app/apps/api/dist apps/api/dist
COPY --from=compile /app/apps/worker/dist apps/worker/dist
RUN mkdir .local-assets .local-secrets .local-mail && chown node:node .local-*
USER node
ENV NODE_ENV=production
CMD ["node","apps/api/dist/main.js"]
