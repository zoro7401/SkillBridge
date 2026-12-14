# Dev B Audit: Courses and Proctoring

## Audit scope and evidence

No code was changed during the audit. The worktree was clean on branch `scaper-fixed`, not the requested `feat/platform-courses-proctor`; that branch was not present among the local or fetched remote branches. Local `main` is at `dbe0367`, while `origin/main` is at `064693c`. The visible implementation commits are `6e882bc` ("fixes") and `3b5c589` ("scraper"). Phase assignments below are inferred from the code, not from phase-labeled commits.

The original Phase 1–4 "Done when" criteria were not found in the repository or available session history. They cannot be copied or scored honestly. Each phase is marked **Partial** for audit purposes: implementation is present in source, but criteria are unavailable and the audit did not run the app or contact Supabase.

A prior chat transcript records a scraper run and `GET /api/courses?limit=5` reporting 65 courses at about 17:02 on Dec 14. This is historical evidence, not an independently verified current DB count.

## Phase 1 — Course schema/API and catalog wiring

**Inferred scope:** course persistence and API, catalog/detail integration, and role sidebar links.

### Files created

- [backend/src/database/courses_proctoring_migration.sql](./backend/src/database/courses_proctoring_migration.sql) — creates the courses, enrollment, and proctoring tables and indexes.
- [backend/src/controllers/coursesController.js](./backend/src/controllers/coursesController.js) — course listing/detail/enrollment and admin scrape/refresh handlers.
- [backend/src/routes/coursesRoutes.js](./backend/src/routes/coursesRoutes.js) — course API route definitions.

### Files modified

- [backend/src/index.js](./backend/src/index.js) — mounts `/api/courses` and `/api/proctoring`.
- [frontend/src/services/coursesService.js](./frontend/src/services/coursesService.js) — adds API calls for course listing, detail, and enrollment-related operations.
- [frontend/src/pages/student/CourseDetail.jsx](./frontend/src/pages/student/CourseDetail.jsx) — fetches course detail; later adjusted to display scraped `description`/`skills` fields.
- [frontend/src/config/studentNavConfig.js](./frontend/src/config/studentNavConfig.js), [frontend/src/config/industryNavConfig.js](./frontend/src/config/industryNavConfig.js), [frontend/src/config/adminNavConfig.js](./frontend/src/config/adminNavConfig.js), and [frontend/src/config/academicianNavConfig.js](./frontend/src/config/academicianNavConfig.js) — add or change footer "Profile" links. The admin and academician links point to their dashboards, not distinct profile pages.
- [codeU.md](./codeU.md) and [update.md](./update.md) — broad codebase/feature documentation added in the implementation commit.

### Files deleted

None.

### Done-when status

**Partial.** Original criteria unavailable. API/UI wiring exists in the files above; live DB behavior was not verified in the audit.

## Phase 2 — Course scraping and admin refresh

**Inferred scope:** manual scraping, source integration, and admin-triggered refresh.

### Files created

- [backend/scripts/scrapeCourses.js](./backend/scripts/scrapeCourses.js) — manual scraper entry point; later updated with the source refactor.
- [backend/src/services/courseScraper.js](./backend/src/services/courseScraper.js) — shared normalization, URL deduplication, upsert, and multi-source orchestration; later refactored for separate sources.
- [backend/src/services/courseSources/tavilySource.js](./backend/src/services/courseSources/tavilySource.js) — Tavily search source.
- [backend/src/services/courseSources/microsoftLearnSource.js](./backend/src/services/courseSources/microsoftLearnSource.js) — Microsoft Learn catalog source.
- [backend/src/services/courseSources/freeCodeCampSource.js](./backend/src/services/courseSources/freeCodeCampSource.js) — freeCodeCamp RSS source.
- [backend/src/services/courseSources/sourceUtils.js](./backend/src/services/courseSources/sourceUtils.js) — robots.txt check and shared delay/user-agent helpers.

### Files modified

- [backend/package.json](./backend/package.json) — adds `scrape:courses` and `@tavily/core`.
- [backend/package-lock.json](./backend/package-lock.json) — dependency lockfile update.
- [backend/.env.example](./backend/.env.example) — adds the `TAVILY_API_KEY` placeholder.
- [backend/src/controllers/coursesController.js](./backend/src/controllers/coursesController.js) — refresh handler invokes all configured sources.
- [README.md](./README.md) — adds migration order and scraper instructions. The Udemy instructions are stale: the current package script is `scrape:courses`, and there is no Udemy source in the current scraper.

### Files deleted

None.

### How to run

From `backend`, run `npm run scrape:courses`. It needs backend Supabase credentials and `TAVILY_API_KEY`. The current scraper calls Tavily, Microsoft Learn, and freeCodeCamp; source errors are caught separately so another source can continue.

### Admin refresh

`POST /api/courses/refresh` runs the same source orchestrator. It has a **five-minute in-memory cooldown per Node process**. A process restart resets the cooldown; separate server processes do not share it. A source error is included in the run summary rather than necessarily failing the whole refresh request.

### Done-when status

**Partial.** Source code is present. The prior chat transcript reports 30 Tavily results, 45 total updates, 15 invalid skips, and a 65-course API total; the audit did not rerun or independently verify those results.

## Phase 3 — Server-side proctoring sessions and deadline

**Inferred scope:** session lifecycle, server-side deadline/grace handling, and event/violation persistence.

### Files created

- [backend/src/controllers/proctoringController.js](./backend/src/controllers/proctoringController.js) — starts/finishes sessions, logs violations/events, and returns integrity summaries.
- [backend/src/routes/proctoringRoutes.js](./backend/src/routes/proctoringRoutes.js) — proctoring route definitions.
- [backend/scripts/testLateSubmission.js](./backend/scripts/testLateSubmission.js) — manual script that waits past the deadline and tests the finish endpoint.

### Files modified

- [backend/src/index.js](./backend/src/index.js) — mounts proctoring routes.
- [backend/src/database/courses_proctoring_migration.sql](./backend/src/database/courses_proctoring_migration.sql) — contains the session, violation, and event schema described below.

### Files deleted

None.

### Important limitation

The finish endpoint rejects a late finish, but the actual student submission flow does not enforce that rejection. In [frontend/src/pages/student/SkillTestStart.jsx](./frontend/src/pages/student/SkillTestStart.jsx), the finish request's non-2xx response is not checked; the code proceeds to `submitSkillTest` anyway. The existing [backend/src/controllers/assessmentController.js](./backend/src/controllers/assessmentController.js) submission handler does not check the proctoring session deadline. So the helper script can demonstrate rejection by `/finish`, but that alone does **not** prove a late assessment result cannot be persisted.

### Done-when status

**Partial.** Server-side deadline code and a test script exist, but the UI-to-assessment submission path bypasses the rejected finish response. The test script was not run in the audit.

## Phase 4 — Browser monitoring and integrity display

**Inferred scope:** local camera/face detection, event logging, and result-page integrity information.

### Files created

- [frontend/src/hooks/useProctoring.js](./frontend/src/hooks/useProctoring.js) — browser camera and MediaPipe face detection.
- [frontend/src/components/common/ProctoringDemo.jsx](./frontend/src/components/common/ProctoringDemo.jsx) — standalone camera demo component.

### Files modified

- [frontend/src/pages/student/SkillTestStart.jsx](./frontend/src/pages/student/SkillTestStart.jsx) — starts camera monitoring and logs face/tab/fullscreen events.
- [frontend/src/pages/student/SkillTestResult.jsx](./frontend/src/pages/student/SkillTestResult.jsx) — fetches and displays integrity status when a summary is returned.

### Files deleted

None.

### Limitations visible in source

Camera denial is not logged as a `camera_denied` event by the student page; result-summary fetch errors are swallowed; and the passed-test flow navigates to the gap report rather than the result page, so the integrity badge is not guaranteed to appear after every test.

### Done-when status

**Partial.** UI and event code exist, but no browser or live endpoint test was run in the audit.

## Later fixes — Course-table/schema issue and Tavily switch

### Files created

The separate scraper-source files listed under Phase 2.

### Files modified

- [backend/src/services/courseScraper.js](./backend/src/services/courseScraper.js), [backend/scripts/scrapeCourses.js](./backend/scripts/scrapeCourses.js), [backend/src/controllers/coursesController.js](./backend/src/controllers/coursesController.js), [backend/package.json](./backend/package.json), [backend/package-lock.json](./backend/package-lock.json), and [backend/.env.example](./backend/.env.example) — refactor/switch to Tavily and add the SDK/key placeholder.
- [frontend/src/pages/student/CourseCatalog.jsx](./frontend/src/pages/student/CourseCatalog.jsx) — consumes course API data, accepts `skills` as well as `tags`, and sends "View Details" to a course's provider URL when available.
- [frontend/src/pages/student/CourseDetail.jsx](./frontend/src/pages/student/CourseDetail.jsx) — uses scraped `description`/`skills` fields as fallbacks.
- [README.md](./README.md) — adds the migration to the setup sequence, but its Udemy command/key instructions do not match the current implementation.

### Files deleted

None.

### Schema-cache fix status

The migration file creates `public.courses`, but there is no schema-cache retry/reload mechanism in the app. No migration application record is in git. A prior chat instructed running the SQL; the recorded scraper/API report suggests the course table existed during that earlier run, but does not prove that every table/index in the migration is applied now. If the API still reports a schema-cache error after applying the migration, a manual PostgREST schema reload may be required.

### Scraper sources now present

Tavily, Microsoft Learn, and freeCodeCamp. There is **no current Udemy scraper**, despite README text saying otherwise.

## Database changes

All of the following are defined in [courses_proctoring_migration.sql](./backend/src/database/courses_proctoring_migration.sql). It contains `CREATE TABLE IF NOT EXISTS` and index creation statements, **no `ALTER TABLE` statements, policies, triggers, or functions**.

- `public.courses`: `id` (text PK), `title`, `provider`, `url` (unique), `description`, `skills` (text array), `level`, `duration`, `price`, `rating`, `image`, `scraped_at`, `created_at`, `updated_at`.
- `public.course_enrollments`: `id` (UUID PK), `user_id`, `course_id` (FK to courses, cascade delete), `progress` (0–100 check), `status` (enrolled/in_progress/completed check), `enrolled_at`, `updated_at`; unique `(user_id, course_id)`.
- `public.proctoring_sessions`: `id`, `user_id`, `test_id`, `status` (active/completed/expired/terminated check), `duration_seconds`, `started_at`, `expires_at`, `finished_at`, `violation_count`, `flagged`, `created_at`.
- `public.proctoring_violations`: `id`, `session_id` (FK to sessions, cascade delete), `user_id`, `reason`, `details` (JSONB), `recorded_at`.
- `public.proctoring_events`: `id`, `attempt_id` (FK to sessions, cascade delete), `user_id`, `type` (no_face/multiple_faces/tab_switch/fullscreen_exit/camera_denied check), `timestamp`, `metadata` (JSONB).

Indexes defined: `idx_courses_url`, `idx_courses_provider`, `idx_courses_skills_gin`, `idx_course_enrollments_user`, `idx_proctoring_sessions_user_test`, `idx_proctoring_violations_session`, and `idx_proctoring_events_attempt`.

**Applied status:** the repo proves these are written to the SQL file, not that the whole migration was applied to the current Supabase DB. The historical report of 65 courses suggests `courses` existed at that time. No current Supabase query was made, so application status for the tables/indexes above is **unverified**.

## API endpoints

All new routes are mounted under `/api`. Role checks below are server-side route middleware.

| Method and path | Auth / role | Request and response shape |
|---|---|---|
| `GET /api/courses` | Authenticated; any role | Optional query filters: `search`, `provider`, `level`, `price`, `skills`, `sort`, `page`, `limit`. Returns `{ courses, total, page, limit, totalPages }`. |
| `GET /api/courses/enrollments` | Authenticated student | No body. Returns `{ enrollments }` for `req.user.id`. |
| `POST /api/courses/enroll` | Authenticated student | Body `{ courseId }`; returns `{ enrollment }`. |
| `POST /api/courses/scrape` | Authenticated admin | Body `{ url, category?, provider? }`; fetches a supplied URL and returns `{ course }`. |
| `POST /api/courses/refresh` | Authenticated admin | No required body. Returns `{ refreshedAt, sources, totals, tavilyResultsReturned }` (or database error details). Five-minute process-local cooldown; returns 429 while cooling down. |
| `GET /api/courses/:id` | Authenticated; any role | Returns `{ course }`, or 404. |
| `GET /api/proctoring/active?testId=…` | Authenticated student | Requires `testId`; returns `{ session }`, possibly `null`. |
| `GET /api/proctoring/summary/:testId` | Authenticated student, admin, or industry | Optional `userId` is honored for admin/industry; returns `{ summary }` or null. |
| `POST /api/proctoring/start` | Authenticated student | Body `{ testId, durationSeconds? }`; returns `{ session, resumed }`. Duration is clamped server-side. |
| `POST /api/proctoring/violation` | Authenticated student | Body `{ sessionId, reason, details? }`; returns `{ violationCount }`. |
| `POST /api/proctoring/events` | Authenticated student | Body `{ attemptId, type, metadata? }`; returns debounce/flag/threshold data. |
| `POST /api/proctoring/finish` | Authenticated student | Body `{ sessionId, status? }`; returns session and elapsed time, or 400 with `expired: true` when after deadline plus grace. |

The existing `POST /api/assessments/skill-tests/:testId/submit` is **not modified** and does not check the proctoring deadline.

## Frontend, environment, dependencies

- **Catalog/detail:** [CourseCatalog.jsx](./frontend/src/pages/student/CourseCatalog.jsx) and [CourseDetail.jsx](./frontend/src/pages/student/CourseDetail.jsx) now fetch course records through the API. Catalog filtering still includes hardcoded option lists; it does not use all available server-side pagination/filter features.
- **Dashboard:** the student dashboard calls `getCourses()`, which now uses the API, so its displayed course is API-backed when the request succeeds.
- **Enrollment:** the detail page uses the existing enrollment service, which persists locally first and falls back to local cache if API calls fail. The new direct course-enrollment helpers in `coursesService.js` are not used by that page.
- **Learning paths:** modules and recommended projects are still generated from local mock/catalog data; progress uses the backend with local fallback. They are **not a list of scraped course rows**.
- **Assessments:** static skill-test questions/scoring remain client-side mock data. Proctoring events are sent to the backend.
- **Sidebar:** student Profile links to `/portfolio`; industry Profile links to `/industry/profile`; admin and academician Profile links go to their dashboard routes.

New or newly consumed backend environment names:

- `TAVILY_API_KEY` — present in `.env.example`.
- `PROCTORING_GRACE_SECONDS`, `PROCTORING_MAX_VIOLATIONS`, `PROCTORING_VIOLATION_POLICY` — read by the controller, but not listed in `.env.example`.
- `BASE_URL`, `AUTH_TOKEN` — used by the manual late-submission script.

New npm package: `@tavily/core`. No frontend package was added. README's `UDEMY_CLIENT_ID`, `UDEMY_CLIENT_SECRET`, and `scrape:udemy` instructions are not implemented in the current source.

## A. Ownership check

No changed path in the local-main diff matches `Resume*`, `Interview*`, resume/interview/skills controllers or routes, `resume_interview_migration.sql`, or AI-provider utility files. No matching/gap-engine source file is modified.

**Exception to "used read-only":** the new assessment UI still calls the existing submission flow. The existing assessment controller documents that a passed result updates `skill_profile`; thus the profile was not directly edited by this feature's migration or controller changes, but a successful assessment can write to it through existing code. It would be inaccurate to say the runtime flow is strictly read-only.

## B. Scraper summary

Current sources: Tavily, Microsoft Learn, freeCodeCamp. Run manually from `backend` with `npm run scrape:courses`; `TAVILY_API_KEY` and Supabase credentials must be configured there.

Admin refresh is `POST /api/courses/refresh`, protected by auth plus admin role middleware. Cooldown is five minutes in process memory. The last count recorded in prior chat history was **65**, but the current DB count is **unknown** because this audit did not query Supabase.

## C. Security and privacy check

- Course role checks: student-only enrollment list/create; admin-only single-URL scrape and all-source refresh; other course reads require authentication but no specific role.
- Proctoring role checks: student-only active/start/violation/event/finish; summary allows student/admin/industry.
- The summary endpoint lets admin/industry specify a `userId` without an organization/ownership check. The single-URL admin scrape endpoint fetches a caller-supplied URL; both deserve review.
- The browser obtains camera video and runs face detection locally. The source sends event types and metadata—not video frames or a video file. No video-upload path was found in the changed files.
- `TAVILY_API_KEY` is read by backend code and is not referenced by frontend code. Source inspection supports backend-only handling; deployed environment configuration was not inspected.
- The migration defines no RLS policies. The backend Supabase client uses the service-role key when configured, so route middleware remains important.

## D. Known issues and manual steps

- Apply `courses_proctoring_migration.sql` in Supabase if it has not already been applied; current application status is unknown.
- If the tables exist but PostgREST still reports a schema-cache error, reload the schema cache manually after applying SQL.
- Add `TAVILY_API_KEY` to `backend/.env`; never put it in a frontend `VITE_` variable.
- The late-submit UI path ignores the rejected `/proctoring/finish` response and continues to submit the assessment result.
- Camera denial is not logged as `camera_denied` by the student test page.
- Catalog/detail API errors can leave loading states or fall back to local enrollment state; the catalog's `getCourses().then(...)` has no visible rejection handler.
- Course modules/projects and assessment questions still contain mock/local data.
- The admin refresh cooldown is process-local, not shared across instances.
- README mentions a Udemy importer and command that the current implementation does not provide.
- No files were deleted. No tests or endpoints were run in this audit.

## E. How to test

1. **Sidebar Profile:** sign in under each role. Student should open `/portfolio`; industry should open `/industry/profile`. Admin and academician links currently go to their dashboards.
2. **Catalog from DB:** apply the migration if needed, ensure the DB has rows, then open `/courses`. Confirm the list and detail content come from `/api/courses` and `/api/courses/:id`.
3. **Late submission:** from `backend`, run `node scripts/testLateSubmission.js` with `BASE_URL` and a student `AUTH_TOKEN`; it takes about 76 seconds and tests `/finish` rejection only. It does **not** prove the browser submission is rejected; the code currently proceeds to submit.
4. **Camera/events:** start a skill test, grant camera permission, then cause a tab/fullscreen or face-count event. Check `proctoring_events` for event rows. Deny camera and note that the current UI does not post `camera_denied`.
5. **Refresh:** configure backend Supabase/Tavily keys, authenticate as admin, and `POST /api/courses/refresh`. Check per-source counts/errors; repeat within five minutes to observe 429. Alternatively run `npm run scrape:courses` from `backend`.
6. **Result integrity:** open a result route for a test and inspect the integrity badge when a proctoring summary exists. A passed test may route to the gap report instead.
7. **Learning paths:** open `/learning-paths`; verify progress persistence separately. The modules and projects are local data, not scraped courses.

## Summary

| Phase | Feature | Status (Done / Partial / Not done) | Files |
|---|---|---|---|
| 1 | Course schema/API, catalog wiring, sidebar links | Partial — source present; original criteria and current DB state unavailable | [Migration](./backend/src/database/courses_proctoring_migration.sql), [courses controller/routes](./backend/src/controllers/coursesController.js), [course service](./frontend/src/services/coursesService.js), [navigation configs](./frontend/src/config/studentNavConfig.js) |
| 2 | Multi-source scraper and admin refresh | Partial — source present; current DB/API results not verified | [Scraper](./backend/src/services/courseScraper.js), [Tavily source](./backend/src/services/courseSources/tavilySource.js), [manual script](./backend/scripts/scrapeCourses.js) |
| 3 | Server proctoring sessions/deadline | Partial — finish endpoint rejects late requests, but UI proceeds to assessment submission | [Controller](./backend/src/controllers/proctoringController.js), [routes](./backend/src/routes/proctoringRoutes.js), [late test](./backend/scripts/testLateSubmission.js) |
| 4 | Browser monitoring/result integrity | Partial — code present; no browser verification, camera-denial gap | [Hook](./frontend/src/hooks/useProctoring.js), [test page](./frontend/src/pages/student/SkillTestStart.jsx), [result page](./frontend/src/pages/student/SkillTestResult.jsx) |
| Later fixes | Course schema/catalog fixes and Tavily switch | Partial — historical run reported 65 rows; current DB state unverified | [Migration](./backend/src/database/courses_proctoring_migration.sql), [Tavily source](./backend/src/services/courseSources/tavilySource.js), [catalog](./frontend/src/pages/student/CourseCatalog.jsx) |
