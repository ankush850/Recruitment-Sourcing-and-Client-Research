#!/bin/sh
set -eu

compose() { docker compose -f docker-compose.postgres.yml "$@"; }

scratch=$(mktemp -d)
suffix="${GITHUB_RUN_ID:-local}-${GITHUB_RUN_ATTEMPT:-1}-$$"
volume="rscr-restored-uploads-$suffix"
app="rscr-restored-app-$suffix"
proxy="rscr-restore-proxy-$suffix"
cleanup() {
  docker logs "$app" 2>/dev/null || true
  docker logs "$proxy" 2>/dev/null || true
  docker rm -f "$proxy" "$app" >/dev/null 2>&1 || true
  docker volume rm "$volume" >/dev/null 2>&1 || true
  rm -rf "$scratch"
}
trap cleanup EXIT

node tests/postgres-restore-smoke.mjs capture http://127.0.0.1:3000 "$scratch/expected.json"
compose exec -T app node scripts/recruiter-access.mjs disable restore-inactive@example.test
image=$(compose images -q app)
network=$(docker inspect -f '{{range $key, $value := .NetworkSettings.Networks}}{{$key}}{{end}}' "$(compose ps -q db)")
compose stop app
compose exec -T db sh -ec '
  export PGPASSWORD="$POSTGRES_PASSWORD"
  pg_dump -U rscr -Fc -f /tmp/rscr-paired.dump rscr
  createdb -U rscr rscr_paired_restore
  pg_restore -U rscr --exit-on-error -d rscr_paired_restore /tmp/rscr-paired.dump
'
compose run -T --rm --no-deps --entrypoint tar app -C /app/uploads -czf - resumes .auth > "$scratch/uploads.tgz"
docker volume create "$volume" >/dev/null
docker run --rm -i --user root --mount "type=volume,source=$volume,target=/restore" \
  --entrypoint sh "$image" -ec 'tar -C /restore -xzf - && chown -R node:node /restore' < "$scratch/uploads.tgz"
docker run -d --name "$app" --network "$network" -p 127.0.0.1:3001:3000 \
  --mount "type=volume,source=$volume,target=/app/uploads" \
  -e "DATABASE_URL=postgresql://rscr:$POSTGRES_PASSWORD@db:5432/rscr_paired_restore" \
  -e JWT_SECRET -e REGISTRATION_TOKEN -e UPLOAD_DIR=/app/uploads \
  -e COOKIE_SECURE=true -e RSCR_PUBLIC_ORIGIN=https://localhost "$image" >/dev/null

docker run -d --name "$proxy" --network host -e RSCR_PUBLIC_HOST=localhost \
  -e RSCR_UPSTREAM=127.0.0.1:3001 -v "$PWD/Caddyfile.production:/etc/caddy/Caddyfile:ro" caddy:2 >/dev/null
for attempt in $(seq 1 30); do
  if docker exec "$proxy" cat /data/caddy/pki/authorities/local/root.crt > "$scratch/caddy.pem" 2>/dev/null; then break; fi
  sleep 1
done
test -s "$scratch/caddy.pem"
export NODE_EXTRA_CA_CERTS="$scratch/caddy.pem"
node tests/postgres-restore-smoke.mjs verify https://localhost "$scratch/expected.json"
docker exec "$app" node scripts/recruiter-access.mjs disable deployment@example.test
node tests/postgres-restore-smoke.mjs disabled https://localhost
docker exec "$app" node scripts/recruiter-access.mjs enable deployment@example.test
node tests/postgres-restore-smoke.mjs enabled https://localhost
