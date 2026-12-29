# Recruitment Sourcing and Client Research (RSCR)

RSCR is a self-hosted applicant tracking system for one trusted recruiting team. It manages internal job records, candidate profiles, applications, interviews and hiring activity. It can prefill candidate profiles from PDF, DOCX and legacy DOC files. Recruiters review extracted values before saving.

The app does not currently connect to external job boards, source candidates online or research prospective clients.

## Local development

Use Node.js 24 LTS and npm. Run the commands from the repository root.

```sh
npm ci
npm run db:generate
```

On Windows PowerShell, prepare the local configuration and database directory.

```powershell
Copy-Item .env.example .env
New-Item -ItemType Directory -Path db -Force
```

On macOS or Linux, use these commands.

```sh
cp .env.example .env
mkdir -p db
```

The template stores SQLite data in `db/rscr.db` and uploads in `uploads/`.

```sh
npm run db:deploy
npm run dev
```

Open `http://localhost:3000` to create the first account. Keep development instances on trusted networks. To try the demo locally, set `SEED_DEMO_DATA=true` before creating any accounts or jobs. The demo login is `admin@rscr.app` with password `admin123`. It includes five jobs, 15 candidates, 16 applications, five interviews, two hires and two rejections. Run `npm run db:seed` to seed manually with that setting. Turning seeding off leaves existing demo accounts and records in place. Use a fresh database for real work.

## Build and run

```sh
npm run build
npm start
```

The build type-checks the application, downloads the configured Google fonts and copies static files into the standalone build. Production startup requires a unique `JWT_SECRET` of at least 32 bytes. If starting the built server locally, set `HOSTNAME=127.0.0.1` to bind it to loopback. Set `COOKIE_SECURE=true` when using HTTPS.

### Docker Compose

Copy `.env.example` to `.env`. Generate separate random values for `JWT_SECRET` and `REGISTRATION_TOKEN`, for example by running this command once for each value.

```sh
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

For SQLite, run `docker compose up -d --build`. For PostgreSQL, also set a strong, URL-safe `POSTGRES_PASSWORD` and run `docker compose -f docker-compose.postgres.yml up -d --build`. Each configuration binds to loopback by default. Open `http://localhost:3000` and enter the registration token on the setup page. Clear the token and recreate the app container to disable registration, or rotate it before sharing it again.

The container runs as the non-root Node user. Before upgrading an existing root-owned deployment, back up the database and uploads and grant the new container user write access to those volumes. For an existing PostgreSQL volume, changing the Compose variable alone does not change the database password. Change it in PostgreSQL before updating the application connection string.

Container startup applies the checked-in Prisma migrations for the selected provider. Back up your database and upload volume before upgrading. To switch providers, use a separate database and migrate the data deliberately.

### Upgrade a database created before migrations

1. Stop app instances and take a backup. For SQLite, copy the database and any remaining WAL files together after stopping all writers, or use SQLite's backup command. For PostgreSQL, take a custom-format dump with `pg_dump`. Verify either backup by restoring to an independent database before changing production.
2. For a local SQLite installation that predates the migration history, run `npm run db:baseline`. For a local PostgreSQL installation, run `npm run db:baseline -- prisma/postgres/schema.prisma`. For Compose, run `docker compose run --rm --entrypoint node app scripts/baseline.mjs`, adding the PostgreSQL Compose file option if applicable. Keep the database service available.
3. The baseline command checks that the live schema matches the original migration before recording it. If the check fails, inspect the schema differences and resolve them before continuing.
4. Run `npm run db:deploy` for SQLite or `npm run db:deploy -- --schema prisma/postgres/schema.prisma` for PostgreSQL. Compose runs the selected migrations when you start the app service.

## Accounts and candidate data

- All accounts share the workspace. Give accounts only to recruiters who should have access to its records and files. Production signup requires the configured token. Local development without a token allows only the initial account.
- Password hashes use bcrypt. Logout revokes the current session on the server. Password changes revoke previous cookies and refresh the current one. Cookies issued before this release require a new sign-in.
- To offboard a recruiter, run `npm run recruiters:access -- disable recruiter@example.test`. In Compose, run `docker compose exec app node scripts/recruiter-access.mjs disable recruiter@example.test` with the matching Compose file. Replacing `disable` with `enable` restores account access and requires a new login. Only the host operator can run this command. Account state is stored under the private upload directory, so keep it persistent and included in backups. Restrict and rotate the registration token when offboarding.
- For public HTTPS, point the host name at the reverse proxy, keep the app bound to loopback and configure `Caddyfile.production` with `RSCR_PUBLIC_HOST`. Set `RSCR_PUBLIC_ORIGIN` to the matching HTTPS origin and `COOKIE_SECURE=true`. The app enforces per-account and overall request limits for login and uploads. Limits are maintained in memory per app process. A multi-instance deployment should also enforce limits at its shared gateway.
- Uploads use a 10 MiB file limit and file signature checks. Parsing runs in a separate process with a deadline and JavaScript heap limit. DOCX archives also have expanded-size and entry-count limits. Scanned documents may need OCR outside RSCR. Confirm parsed names, contact data, experience and education before saving.
- Uploading a résumé stores it before the candidate is saved. Downloads require a reference from a saved candidate. Detached files become eligible for quarantine after 24 hours. Back up the database and upload volume together.

### Résumé retention

Run `npm run resumes:retention` to preview the number of old, unattached files. Stop every app instance before moving files, then run `npm run resumes:retention -- --apply --app-stopped`. In Compose, stop the app service and run `docker compose run --rm --entrypoint node app scripts/resume-retention.mjs --apply --app-stopped` with the matching Compose file. PostgreSQL must stay online.

The command moves eligible files into a new folder under `UPLOAD_DIR/quarantine`. The app cannot download them from there. Review the quarantine and dispose of it according to your retention policy. To recover a file, move it back to the `resumes` directory under the original name.

For a full recovery, capture a consistent database backup and upload volume while app writers are stopped. The upload volume includes both the `resumes` folder and the private `.auth` account state. Restore them to an isolated instance, record a successful authenticated download of a restored attachment, and verify account access settings. Rotate the signing secret before returning a disaster recovery instance to service and review any access changes made after the backup.

## Hiring workflow

Create a job and candidate, attach a résumé, and add the candidate to an open job. Move the application across Applied, Screening, Interview, Selected and Hired or Rejected with the Kanban board or card menu. Recruiters can move records back to correct mistakes. Each change adds a history entry. Deleting an application removes its history and interviews.

Interview scheduling, completion and feedback are separate from application stages. Upcoming interview counts use the server's local date and time. Set the server timezone consistently with the team's scheduling conventions.

## Development checks

| Command | Purpose |
| --- | --- |
| `npm run lint` | Check source with ESLint |
| `npm run typecheck` | Run TypeScript type checking |
| `npm test` | Test parsing, API guards, migrations, backup restore and retention using temporary data |
| `npm run test:browser` | Exercise workspace setup, job creation and résumé intake in Chromium after building the app |
| `npm run build` | Build the standalone Next.js app |
| `npm run db:generate` | Regenerate the Prisma client for the active schema |
| `npm run db:deploy` | Apply checked-in migrations |
| `npm run db:baseline` | Adopt the initial migration after verifying a matching legacy schema |
| `npm run db:seed` | Seed a private development demo when enabled |

The test suite requires the default SQLite Prisma client. It creates its own temporary database and does not use your local data.

Install Chromium for browser tests with `npx playwright install chromium`. On Windows with Microsoft Edge installed, you can set `RSCR_BROWSER_CHANNEL=msedge` instead. The Compose CI job exercises both database providers.

## Layout

- `src/components` contains the React views.
- `src/app/api` contains the Next.js REST endpoints for authentication, dashboard, jobs, candidates, applications, interviews and résumé downloads.
- `src/lib` contains the auth, storage, parser and demo data code.
- `prisma` contains the SQLite and PostgreSQL schemas for users, jobs, candidates, applications, history and interviews.
- `scripts` contains deployment helpers and document fixtures.
- `tests` contains the regression suites.

Developed by Ankur Singh Rawat. Licensed under the [Apache License 2.0](LICENSE).
