# Recruitment Sourcing and Client Research (RSCR)

**A Self-Hostable Applicant Tracking System**

Built and maintained by **Ankur Singh Rawat**.

Recruitment Sourcing and Client Research (**RSCR**) is a lightweight, self-hostable Applicant Tracking System (ATS) designed around six core modules without unnecessary complexity:

1. **Job Management** - Create, edit, open, close, and delete job postings.
2. **Candidate Management** - Maintain candidate profiles, resumes, skills, notes, and tags.
3. **Application and Pipeline** - Visual Kanban board with full stage transition history.
4. **Resume Parsing** - Upload PDF, DOC, and DOCX resumes with deterministic field extraction.
5. **Interview Management** - Schedule, complete, cancel, and record interview feedback.
6. **Dashboard** - Headline recruitment metrics, pipeline breakdown, and recent activity feed.

---

## Tech Stack

| Layer | Technology |
| --- | --- |
| Frontend | Next.js (App Router), TypeScript, Tailwind CSS, shadcn/ui |
| Backend | Node.js runtime, TypeScript, Next.js Route Handlers (REST API) |
| Database | SQLite (default) or PostgreSQL via Prisma ORM |
| Authentication | JWT session cookies (HttpOnly) with bcrypt password hashing |
| File Storage | Local filesystem driver behind a pluggable storage interface |
| Deployment | Docker and Docker Compose |

---

## Quick Start (Docker)

```bash
git clone https://github.com/ankush850/Recruitment-Sourcing-and-Client-Research.git
cd Recruitment-Sourcing-and-Client-Research
docker compose up -d
```

Open `http://localhost:3000` and sign in with the seeded demo account:

| Email | Password |
| --- | --- |
| `admin@rscr.app` | `admin123` |

Demo data (5 jobs, 15 candidates, applications across all pipeline stages, 3 hires, and 5 interviews) is seeded automatically on first startup when the database is empty. Set `SEED_DEMO_DATA=false` to disable automatic seeding.

### PostgreSQL Setup

The default Docker Compose configuration uses SQLite with zero external dependencies. To run with PostgreSQL instead:

```bash
docker compose -f docker-compose.postgres.yml up -d
```

This builds the application against the PostgreSQL Prisma schema and starts a `postgres:16` container.

---

## Local Installation (Without Docker)

**Prerequisites:** Node.js 20+ (or Bun) and npm, bun, or pnpm. No external database server is required because SQLite is configured by default.

```bash
# 1. Clone the repository
git clone https://github.com/ankush850/Recruitment-Sourcing-and-Client-Research.git
cd Recruitment-Sourcing-and-Client-Research

# 2. Install dependencies
npm install

# 3. Create your environment file
cp .env.example .env

# 4. Push the database schema
npm run db:push

# 5. Start the development server
npm run dev
```

Open `http://localhost:3000` in your browser.

On the first run against an empty database, demo data is seeded automatically when `SEED_DEMO_DATA=true` (the default in `.env.example`). You can also seed manually using `bun run db:seed` or disable seeding with `SEED_DEMO_DATA=false` and create your own account through the sign-up page.

| Email | Password |
| --- | --- |
| `admin@rscr.app` | `admin123` |

### Available Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the development server (auto-seeds empty database) |
| `npm run build` | Create a standalone production build |
| `npm run start` | Start the production server |
| `npm run lint` | Run ESLint across the project |
| `npm run db:push` | Push the Prisma schema to the configured database |
| `npm run db:seed` | Seed demo data manually (requires Bun) |

To switch to PostgreSQL locally, update the datasource provider in `prisma/schema.prisma` to `postgresql` (a reference schema is provided at `prisma/schema.postgres.prisma`), set `DATABASE_URL` in `.env`, and run `npm run db:push`.

---

## Accounts and Authentication

1. **First-Run Setup:** When deployed with an empty database and seeding disabled, RSCR detects that no user accounts exist and presents a workspace setup screen to create the initial account.
2. **Open Sign-Up:** Additional recruiters can register accounts from the sign-in screen using their name, email, and password.
3. **Demo Seed:** Running with `SEED_DEMO_DATA=true` creates the `admin@rscr.app` / `admin123` demo account alongside sample recruitment data.

---

## Core Workflow

The end-to-end hiring workflow follows a structured pipeline:

```text
Login -> Create Job -> Create Candidate -> Upload and Parse Resume
  -> Review Profile -> Apply to Job -> Applied -> Screening -> Interview
  -> Schedule Interview -> Complete Interview -> Feedback -> Selected -> Hired
```

Candidates can also be moved to the `Rejected` terminal stage or have their jobs closed at any time. Pipeline stage transitions are supported via drag-and-drop on the Kanban board as well as card action menus for touch devices.

---

## Project Structure

```text
src/
  app/
    page.tsx                   # Single-page application shell (auth and all views)
    api/                       # REST API route handlers
      auth/                    #   login, logout, register, me, password, status
      jobs/                    #   /api/jobs, /api/jobs/:id
      candidates/              #   /api/candidates, /api/candidates/:id
      candidates/parse-resume/ #   resume upload and deterministic parsing
      applications/            #   /api/applications, /api/applications/:id
      interviews/              #   /api/interviews, /api/interviews/:id
      dashboard/               #   metrics, pipeline counts, and recent activity
      resumes/                 #   authenticated resume download
  components/                  # Application views and UI components
  lib/
    auth.ts                    # JWT session management and bcrypt helpers
    storage.ts                 # StorageDriver interface and local filesystem driver
    resume-parser.ts           # ResumeParser interface and deterministic parser
    constants.ts               # Pipeline stages, statuses, and application constants
    client.ts                  # Typed frontend API client
prisma/
  schema.prisma                # SQLite datasource (default)
  schema.postgres.prisma       # PostgreSQL datasource variant
scripts/
  seed.ts                      # Standalone demo data seeder
Dockerfile                     # Multi-stage container build (sqlite or postgresql)
docker-compose.yml             # Single-container SQLite deployment
docker-compose.postgres.yml    # Application + PostgreSQL 16 deployment
```

---

## Database Model

The data model consists of six core entities:

- **User** - Recruiter account credentials with bcrypt-hashed passwords.
- **Job** - Position title, description, required skills, experience, location, salary, employment type, and status (`Open` or `Closed`).
- **Candidate** - Contact details, stored resume reference, skills, experience, education, notes, and tags.
- **Application** - Links a candidate to a job with current pipeline stage, derived status, and application timestamp.
- **ApplicationHistory** - Audit trail of every stage transition (`previousStage` to `newStage`).
- **Interview** - Scheduled session linked to an application with interviewer, date, time, status (`Scheduled`, `Completed`, or `Cancelled`), and feedback.

Pipeline stages: `Applied` -> `Screening` -> `Interview` -> `Selected` -> `Hired`, with `Rejected` as a separate terminal stage.

---

## Security

- Passwords are hashed using bcrypt and validated with length constraints.
- Sessions use HS256-signed JWTs stored in `HttpOnly`, `SameSite=Lax` cookies.
- All operational API routes enforce session authentication.
- Resume uploads validate file extensions and file signatures (magic bytes) and enforce a 10 MB size limit.
- Resume downloads are authenticated and protected against path traversal and header injection.
- Set a strong random `JWT_SECRET` in production (see `.env.example`), and set `COOKIE_SECURE=true` when serving over HTTPS.

---

**Author:** Ankur Singh Rawat
