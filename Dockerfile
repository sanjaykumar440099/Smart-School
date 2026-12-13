FROM node:24.20.0-bookworm-slim

WORKDIR /app

RUN apt-get update && apt-get install -y \
    openssl \
    ca-certificates \
    python3 \
    make \
    g++ \
    postgresql-client \
    && rm -rf /var/lib/apt/lists/*

RUN npm install -g pnpm@12.27.0

COPY . .

RUN pnpm install --frozen-lockfile

RUN PLATFORM_DATABASE_URL="postgresql://build:build@localhost:5432/platform" \
    SCHOOL_DATABASE_URL="postgresql://build:build@localhost:5432/school" \
    pnpm db:generate

RUN pnpm --filter @smart-school/database-clients build

RUN pnpm --filter @smart-school/reporting build

RUN pnpm --filter @smart-school/api build

RUN pnpm --filter @smart-school/worker build

RUN mkdir -p /app/.local-assets \
    /app/.local-secrets \
    /app/.local-mail \
    && chown -R node:node /app

ENV NODE_ENV=production
ENV SECRET_STORE_DRIVER=openbao
ENV OPENBAO_ADDR=https://openbao:8200
ENV OPENBAO_KV_MOUNT=smart-school
ENV NODE_EXTRA_CA_CERTS=/run/secrets/openbao_ca.crt

USER node

EXPOSE 3000

CMD ["pnpm", "--filter", "@smart-school/api", "start:prod"]
