#!/bin/sh
set -e

node scripts/start.mjs --check
./node_modules/.bin/prisma migrate deploy --schema "$(cat active-schema)"
exec node scripts/start.mjs
