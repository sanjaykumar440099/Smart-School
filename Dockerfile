
FROM node:24.20.0-bookworm-slim

WORKDIR /app

# Install required system dependencies
RUN apt-get update && apt-get install -y --no-install-recommends \
    openssl \
    ca-certificates \
    python3 \
    make \
    g++ \
    postgresql-client \
    && rm -rf /var/lib/apt/lists/*

# Install pnpm
RUN npm install -g pnpm@12.27.0 \
    && npm cache clean --force

# Copy application source
COPY . .

# Install workspace dependencies
RUN pnpm install --frozen-lockfile

# Generate Prisma database clients
RUN PLATFORM_DATABASE_URL="postgresql://build:build@localhost:5432/platform" \
    SCHOOL_DATABASE_URL="postgresql://build:build@localhost:5432/school" \
    pnpm db:generate

# Build shared packages and backend applications
RUN pnpm --filter @smart-school/database-clients build

RUN pnpm --filter @smart-school/reporting build

RUN pnpm --filter @smart-school/api build

RUN pnpm --filter @smart-school/worker build

# Create writable runtime directories only
RUN mkdir -p \
    /app/.local-assets \
    /app/.local-secrets \
    /app/.local-mail \
    && chown node:node \
    /app/.local-assets \
    /app/.local-secrets \
    /app/.local-mail

# Production environment
ENV NODE_ENV=production
ENV SECRET_STORE_DRIVER=openbao
ENV OPENBAO_ADDR=https://openbao:8200
ENV OPENBAO_KV_MOUNT=smart-school
ENV NODE_EXTRA_CA_CERTS=/run/secrets/openbao_ca.crt

# Run as non-root user
USER node

EXPOSE 3000

CMD ["pnpm", "--filter", "@smart-school/api", "start:prod"]
