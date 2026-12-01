# Binhlaig Sheet / Office

One Next.js application with Free Edition at `/` and `/sheets` and administrator-only Office at `/office`. MongoDB remains exclusively for Better Auth; cloud workbooks use PostgreSQL through Spring Boot. Anonymous drafts are never uploaded automatically.

## Office HTTP 401: resolved locally

The exact cause was **missing Office verification-key configuration in the running Spring Boot process**. Next.js correctly loaded `.env.local` with a canonical Base64 key decoding to 32 bytes. The backend process had no Office key (decoded length 0), and its `.env` had no Office entries. Spring Boot did not load that file automatically. The Sheet security chain deliberately failed closed before controller execution. Issuer/audience defaults already matched. The frontend HS256 implementation, timestamps, token type and POS exclusion were correct; no key regeneration was required.

The backend now imports an optional, Office-only `.env.office` properties file from its working directory. The existing frontend key was reused in that ignored local file. POS environment settings are not imported/replaced by this configuration change. Docker build contexts exclude secret environment files. Production should keep using server/container secret configuration, without the local file or development profile.

The local backend was rebuilt and restarted using its executable JAR. Its former Maven launch relied on a temporary argument file deleted when the original process exited, so replaying that launch failed; the JAR launch restored the service using the existing backend `.env` plus Office settings. It is now running locally on port 8080. No commit, push or production deployment was made.

## Verified configuration

- Next.js loads `.env.local` before `.env`; `SPRING_API_URL=http://localhost:8080`.
- Both applications now load Office configuration, with **matching decoded 32-byte keys**.
- Issuer: `binhlaig-office`; audience: `binhlaig-sheet-api`; both match.
- JWT algorithm HS256 signs the decoded bytes, not Base64 text. Subject comes from a database-verified Better Auth `session.user.id`. Required `type` is `OFFICE`; `iat`/`exp` use Unix seconds; frontend lifetime is 120 seconds (backend maximum 900).
- Better Auth verification disables cookie-cache shortcuts and still enforces the configured Office administrator. Existing 7-day expiration, 1-day refresh age, sign-in and registration restrictions are preserved.
- Backend `@Order(1)` Sheet chain matches `/api/sheet/**`. Its filter is constructed locally, not registered as a global bean. The POS `@Component` filter can also be servlet-registered, but its existing `shouldNotFilter` explicitly excludes Sheet paths; runtime and automated isolation tests passed. POS authentication code was not changed.
- WorkbookController executes successfully: authenticated list returned 200 with the real empty page. Read-only PostgreSQL queries confirmed `sheet.workbooks` exists and Flyway V61 succeeded. No workbook was created, uploaded or deleted by live verification.

## Server environment

See `.env.example`. Configure the same Office key/issuer/audience on both servers; never use NEXT_PUBLIC_ variables for these values.

```text
SPRING_API_URL=http://localhost:8080
OFFICE_JWT_SECRET_BASE64=<standard Base64 of the existing shared key; >=32 decoded bytes>
OFFICE_JWT_ISSUER=binhlaig-office
OFFICE_JWT_AUDIENCE=binhlaig-sheet-api
OFFICE_FRONTEND_ORIGIN=http://localhost:3000
```

Production backend origin: `https://api.binhlaig.com`. Preserve existing MONGODB_URI, MONGODB_DB, MONGODB_TRANSACTIONS, BETTER_AUTH_SECRET, BETTER_AUTH_URL, OFFICE_ADMIN_EMAIL and OFFICE_ALLOW_SIGNUP configuration. Next.js does not connect directly to PostgreSQL.

For local Java execution, run from the backend repository root so its optional `.env.office` import resolves. `.env.office` is excluded from Git and Docker. Its development-only settings enable the `office-local` profile and `OFFICE_JWT_DIAGNOSTICS=true`. Production diagnostics stay off even if the switch is mistakenly enabled with a prod/production profile.

## Safe diagnostics

Next.js creates a UUID correlation ID and forwards it as X-Request-ID. Development logs contain configuration availability, backend status, the reported Sheet chain, and allowlisted failure categories only. Backend development diagnostics distinguish missing configuration/bearer, signature/issuer/audience/type errors, expiry, future issued-at, missing subject and excessive lifetime. They are default-off, require local/dev/office-local, and are disabled by prod/production. Production authentication responses remain generic. No diagnostic logs contain signing keys, complete JWTs, passwords, MongoDB credentials or Authorization header contents.

Local scripts:

- `node scripts/verify-office-integration.mjs`: reuses an existing active admin session, verifies it through Better Auth, exercises the real signer and read-only live security checks, then checks dashboard/public routes. Does not print credentials or tokens. Fails when expected statuses are not returned.
- `node scripts/test-sheet-token.mjs`: isolated signer contract tests using an in-memory test key.
- `python scripts/local-office-runtime.py <backend-pid>`: Windows-only read-only process configuration comparison; requires permission to inspect that process. Prints only configuration presence, decoded key length and match flags.
- `python scripts/start-local-office-backend.py`: starts the built local JAR hidden using existing backend configuration. Refuses to start another process if port 8080 is occupied. Requires backend process/filesystem permissions; does not regenerate secrets.

## Executed results

- Better Auth database-backed session verification: **200**, expected administrator.
- Direct Spring list with a valid Office JWT: **200**, real metadata page with 0 records.
- Next.js workbook proxy: **200**; dashboard: **200**, real empty list rendered.
- Missing bearer, wrong signature/issuer/audience, expired token, future issued-at, excessive lifetime and missing subject: **401** each.
- USER/STAFF/SUPER_ADMIN types with an Office-key signature: **401** each.
- USER/STAFF/SUPER_ADMIN tokens signed with the actual independent POS key: **401** on Sheet. These are token-isolation checks, not successful POS account/session login tests.
- Office JWT on POS `/api/me`, Staff `/api/staff/list` and Factory `/api/factory/costings`: **401** each.
- Public `/` and `/sheets`: **200** without authentication.
- Backend JDK 21 `mvnw.cmd -q verify`: **passed**, 476 tests reported, 218 passed, 258 skipped, 0 failures/errors. The skipped tests include opt-in database integration tests; they are not claimed as executed. The package was built successfully. Build log: backend `office-jwt-fix-build.log`.
- Frontend TypeScript, lint, token contract test and production build: **passed**. The existing parent-lockfile warning remains; build uses existing Google Fonts.

## Files changed by this JWT fix

Frontend:

- Modified `lib/spring-api.ts`, `lib/workbook-proxy.ts`, `components/office/WorkbookList.tsx`, `scripts/verify-office-integration.mjs`, and this README.
- Created `scripts/local-office-runtime.py` and `scripts/start-local-office-backend.py`.

Backend paths relative to `../pos_project/backend_spring_boot/spring_pos_api`:

- Modified `.gitignore`, `src/main/resources/application.yml`, `src/main/java/com/binhlaig/pos/modules/sheet/security/SheetSecurityConfig.java`, `src/test/java/com/binhlaig/pos/modules/sheet/WorkbookApiTest.java`, and `docs/sheet-api-contract.md`.
- Created `.dockerignore`, ignored `.env.office`, `.env.office.example`, `src/test/java/com/binhlaig/pos/modules/sheet/OfficeJwtDiagnosticsTest.java`, and `src/test/java/com/binhlaig/pos/modules/sheet/OfficeJwtProductionDiagnosticsTest.java`.
- Generated build/runtime logs and target outputs are not source changes. All pre-existing local edits in both repositories were retained.

## Remaining scope

There is no remaining Office authentication blocker in the tested local setup. The existing cloud workbook editor/create/trash UI, autosave and draft recovery remain separate implementation work; this JWT fix does not claim those features are complete. The dashboard lists actual backend records without mocks. Production secret provisioning and deployment were not performed. Full browser editing/import/export/printing and multi-device persistence tests were not run.
