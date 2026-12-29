# RSCR Docker image
# Build args:
#   DATABASE_PROVIDER=sqlite (default) | postgresql
# Run args (env):
#   DATABASE_URL, JWT_SECRET, UPLOAD_DIR, SEED_DEMO_DATA

FROM node:24-bookworm-slim AS deps
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
RUN npm ci

FROM deps AS builder
WORKDIR /app
COPY . .
# Pick the Prisma datasource provider at build time (sqlite | postgresql)
ARG DATABASE_PROVIDER=sqlite
RUN case "$DATABASE_PROVIDER" in \
      sqlite) schema=prisma/schema.prisma ;; \
      postgresql) schema=prisma/postgres/schema.prisma ;; \
      *) echo "Invalid DATABASE_PROVIDER"; exit 1 ;; \
    esac && printf '%s\n' "$schema" > /app/active-schema && \
    npm run db:generate -- --schema "$schema"
ENV NEXT_TELEMETRY_DISABLED=1
ENV SEED_DEMO_DATA=false
RUN npm run build

FROM deps AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1

# Next.js standalone server (already includes .next/static and public)
COPY --from=builder /app/.next/standalone ./
# Prisma CLI and migrations for the selected database provider.
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/prisma ./prisma
COPY --from=builder /app/active-schema ./active-schema
COPY --from=builder /app/scripts/start.mjs ./scripts/start.mjs
COPY --from=builder /app/scripts/baseline.mjs ./scripts/baseline.mjs
COPY --from=builder /app/scripts/resume-retention.mjs ./scripts/resume-retention.mjs
COPY --from=builder /app/src/lib/session-state.ts ./src/lib/session-state.ts
COPY --from=builder /app/scripts/recruiter-access.mjs ./scripts/recruiter-access.mjs
COPY docker-entrypoint.sh ./
RUN chmod +x docker-entrypoint.sh

RUN mkdir -p /app/db /app/uploads && chown node:node /app/db /app/uploads
USER node
ENV PORT=3000
ENV HOSTNAME=0.0.0.0
EXPOSE 3000

ENTRYPOINT ["./docker-entrypoint.sh"]
