# RSCR project and AI skill audit

This report records the initial audit findings. See [RSCR-FIX-STATUS.md](RSCR-FIX-STATUS.md) for the current remediation status.

Reviewed local commit `85db772` on Windows with Node 24.19 and npm 11.17. The marketplace requirements come from the supplied email. I could not independently verify the seller page, demand, pricing or sales.

## Decision

**Build a small pilot for résumé intake. Defer a paid listing.** The most useful reusable feature is the combination of text extraction, structured fields and recruiter review. The biggest gap is silent errors. A recruiter can correct a blank field quickly. A plausible but wrong number may go unnoticed.

The current product is a shared applicant tracking system. It stores jobs internally. I found no external job publishing, live sourcing, company enrichment or client research workflow. A client research skill would require new development. Pipeline reporting is a credible second option for existing RSCR users, but requires an authenticated data source or an export.

## Checks and evidence

| Check | Result |
|---|---|
| Repository review | Inspected the README, package scripts, setup, app views, API handlers, shared libraries, schemas, demo data and deployment files. No npm test script or automated regression suite found. |
| Static checks | ESLint and TypeScript passed after Prisma generation. Several lint rules are disabled and Next skips type errors. Run both checks separately in CI. |
| Database | Both schemas have the same models and differ by provider. PostgreSQL schema validation passed. SQLite schema push initially failed on a missing database file and succeeded after the client created the file. |
| Production build | Next compiled and generated 17 pages, then npm failed on Windows because the script uses cp. I launched the generated server directly on loopback for API checks. This does not verify packaged static assets. |
| SQLite API smoke test | Demo login and dashboard worked. Created a job, parsed a DOCX, created a candidate and application, moved through screening and interview, scheduled and completed an interview with feedback, then moved to selected and hired. Final history contained five entries. |
| Coverage boundaries | No Docker or Bun executable available. No live PostgreSQL, browser interaction, legacy DOC, OCR, load test, marketplace runtime or penetration test. |

## README review

| Section | Assessment and suggested correction |
|---|---|
| Title and overview | All six ATS modules have implementations. Describe sourcing and client research as outside current scope. Clarify that jobs are internal records. |
| Tech stack | Next.js, React, TypeScript, Prisma, local storage, JWT and bcrypt match the code. The Docker runtime and npm start script use Bun. |
| Docker quick start | Clone URL matches the configured origin. Demo login worked locally. Correct the seed counts to 5 jobs (4 open), 15 candidates, 16 applications, 5 interviews, 2 hires and 2 rejections. Mark this configuration for private demos. |
| PostgreSQL | The Compose file selects the alternate schema at build time. Document rebuilding after switching providers, configuring database credentials and checking backups. |
| Local installation | The environment template points to /app/db/custom.db and /app/uploads. Provide local paths such as file:../db/custom.db relative to the Prisma schema and ./uploads relative to the app. Create the db directory first. Document a tested Node version. Locked pdf-parse requires Node 20.16 through 20.x or 22.3 and above. |
| Scripts | dev uses tee, build uses cp, and start requires Bun, tee and POSIX environment syntax. Replace these with portable Node scripts or document supported shells. Mention that db:push accepts potential data loss. |
| Accounts | First-run detection and open registration exist. Explain that new registrations join the same dataset and the initial account has no special role. Turning off seeding does not disable registration or remove existing demo users. |
| Workflow | Drag handling and card menus exist. The sequence is illustrative. The API permits any valid stage, including moving away from Rejected or Hired. Interview completion and stage changes are separate operations. |
| Structure and model | Main paths and six models match. Add src/instrumentation.ts and src/lib/seed.ts. History is removed by cascading deletes, so it is not a permanent audit record. |
| Security | Session checks, password hashing, cookie attributes, file extension and signature checks, 10 MiB file limit, path checks and filename sanitization exist. Document the access and deployment limitations below. |
| Attribution | README, package metadata and app credit Ankur Singh Rawat. The email addresses Ankush. Confirm intended credit before publishing. Older OpenRecruitOS names remain in comments and startup logs. No root license file found. |

## Fix before using real candidate data

1. **Restrict workspace access.** Registration immediately creates a session. Business routes check login but records have no workspace ownership. Anyone who can register joins the shared data pool. For a single team, restrict network access and require invitations after first setup. For multiple organizations, add workspace membership and enforce it on every record and download. See [OWASP authorization guidance](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html). Relevant files include src/app/api/auth/register/route.ts, src/lib/api.ts, src/app/api/resumes/route.ts and prisma/schema.prisma.
2. **Separate demo and production defaults.** Both Compose files default to demo seeding and a known signing secret. src/lib/auth.ts warns and continues. Require a unique secret, disable production seeding, replace sample database credentials and pass COOKIE_SECURE through Compose for HTTPS. The README mentions this flag but the supplied Compose files omit it.
3. **Protect existing databases.** docker-entrypoint.sh and package.json use db push --accept-data-loss. Replace automatic destructive schema synchronization with reviewed migrations and tested backups. See [Prisma CLI documentation](https://www.prisma.io/docs/orm/v6/reference/prisma-cli-reference).
4. **Manage résumé retention.** The parse route stores files before saving a candidate. Replacement and deletion clean up attached files, but cancelled uploads can remain. Expire unattached files and return a review warning when extracted text is empty.
5. **Align workflow rules.** The application dialog filters open jobs while the creation API only checks job existence. Enforce the agreed rule on the server. The dashboard counts every scheduled interview as upcoming regardless of date. Filter by date and time or label it Scheduled.

## Parser findings

Direct tests of src/lib/resume-parser.ts produced these results. They identify specific failures and cannot establish an overall accuracy rate.

| Input | Observed result |
|---|---|
| Included PDF and DOCX | Both populated six fields. PDF returned REST API and REST separately and missed Jest. The dictionary stops at 12 matches. |
| José García followed by Software Engineer and B.Tech 2018 | Returned Software Engineer as the name and 8 years of experience from education alone. |
| 2.5 years experience | Returned 5 years. |
| Data Analyst before the name, then 2020-2023 before a valid phone | Returned Data Analyst as the name, missed the phone and inferred 6 years. |
| Empty text | Returned six blank strings. The upload UI can report success without usable fields. |

## Pilot specification

Take one or more text PDFs or DOCX files and produce one reviewable row per file. Include the source filename, six existing fields, evidence for uncertain extractions and a review reason. Leave unsupported values blank. Flag unreadable files and possible duplicates without merging. Treat document text as data. Avoid ranking candidates or sending personal data to external services by default.

Reuse the TypeScript parser interface. Add a small command-line wrapper, CSV and JSON output, and regression tests. Keep database credentials, seed records, uploads and sample résumés outside the submission. Per the email, use a root SKILL.md and stay within 50 MB. Check the actual host supports the dependencies before promising compatibility.

**Suggested release test** — Compare the pilot with a plain agent prompt on 30–50 synthetic documents covering varied layouts, names, date ranges, scans and nontechnical roles. Track field correctness, unsupported values, missed files and recruiter correction time. Require every input to have an output or explicit error, all known regression cases to pass, and a measurable reduction in review time. Ask recruiters to try the result before setting a price.
