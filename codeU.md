# SkillBridge Codebase Analysis

**Analysis date:** 2026-12-13

## Problem Statement

Students, academic institutions, faculty, and industry recruiters lack one shared, evidence-based view of employability. Traditional resumes mainly contain self-reported claims, while students often cannot clearly identify skill gaps between their current abilities and target roles or job requirements. Recruiters have difficulty verifying claimed skills, and institutions have limited visibility into student placement readiness and system-wide skill shortages.

The problem is to build a platform that:

- Creates a per-skill student profile containing a score, trust level, evidence, and timestamp.
- Helps students identify skill gaps against target roles and opportunities.
- Recommends learning paths and projects to close identified gaps.
- Lets industry recruiters post opportunities, evaluate skill-based matches, review candidates, manage application stages, and communicate with applicants.
- Gives institutions and faculty visibility into student readiness and skill gaps.
- Enables evidence-backed portfolio, assessment, certification, and project verification.

## 1. Executive Summary

SkillBridge is a React 18 single-page application with an Express backend and Supabase/Postgres persistence. It serves four application areas:

- Students
- Industry recruiters
- Institution administrators
- Academicians/faculty

The core student-to-recruiter loop is substantially implemented: authentication, onboarding, skill assessments, skill profiles, opportunity posting and discovery, applications, recruiter pipeline updates, messaging, portfolio evidence, certificate review, learning paths, and AI career advice.

The project is strongest as a prototype/MVP. Several institutional, course, notification, challenge, and analytics surfaces still use frontend seed/mock data. The frontend production build succeeds, but this analysis did not have live Supabase credentials or a running deployed backend, so it does not claim that every database-backed flow was exercised end-to-end.

## 2. Verification Performed

- Inventory of frontend routes and pages
- Inventory of backend routes and controllers
- Review of frontend services and their API/mock/localStorage behavior
- Review of SQL migrations and persisted data model
- Review of authentication and role-gating code
- Review of existing product documentation
- Frontend dependency installation
- Frontend production build
- Backend JavaScript syntax check
- Dependency audit of production dependencies

### Build result

- Frontend production build: **passes**
- Backend source syntax check: **passes**
- Frontend bundle: builds successfully, with a bundle-size warning
- JavaScript test suite: **none present**
- Live database integration test: **not run** because credentials and a live environment were not available
- Browser/E2E test suite: **none present**

## 3. Technology Stack

### Frontend

- React 18
- Vite 5
- React Router 6
- Tailwind CSS 3
- Supabase JavaScript client
- Phosphor Icons
- Framer Motion
- MediaPipe Tasks Vision

### Backend

- Node.js ES modules
- Express 4
- Supabase/Postgres
- Supabase Auth
- bcryptjs
- jsonwebtoken
- multer
- express-rate-limit
- CORS and compression

### AI

- Google Gemini
- Groq fallback providers
- OpenRouter fallback providers
- RAG retrieval against a Supabase knowledge base

### Deployment

- Render configuration for the backend
- Vercel rewrite configuration for the frontend SPA

## 4. Status Legend

- **Working**: UI and persistence/API wiring are present and coherent
- **Partially working**: main UI exists, but it depends on mock data, falls back locally, or has an incomplete workflow
- **UI only**: visible controls or screens exist, but the related functionality is absent
- **Not implemented**: no meaningful implementation or data model exists
- **Environment-dependent**: implementation exists, but live operation depends on valid external credentials/services

## 5. Complete Feature Inventory

### 5.1 Public and Shared Experience

| Feature | Route | Status | Notes |
|---|---|---|---|
| Landing page | `/` | Working | Public entry and authenticated-user redirect |
| Email/password login | `/login` | Working | Backend JWT and HttpOnly cookie support |
| Google OAuth login | `/login` | Environment-dependent | Supabase OAuth configuration and provider setup required |
| Role selection signup | `/signup` | Working | Student, academician, and industry registration |
| Logout | Global | Working | Supabase session and local JWT/cookie cleanup |
| Protected route gating | Global | Working | Redirects based on authentication and role |
| Role-based navigation | Global | Working | Separate student, industry, admin, and academician configs |
| Public student passport | `/passport/:userId` | Working | Reads public portfolio data |
| Portal pending page | `/portal-pending` | Working | Admin role without a matching admin page path may land here |
| Not-found page | `*` | Working | React Router fallback |
| Session restoration | Global | Working | Supabase session or legacy local session is restored |

### 5.2 Authentication and Accounts

| Feature | Status | Notes |
|---|---|---|
| Password registration | Working | bcrypt password hashing and users-table insertion |
| Password login | Working | JWT, optional remember-me cookie behavior |
| Google account sync | Working, environment-dependent | Creates or updates a linked Supabase profile |
| Password change | Working | Email/password accounts only |
| Google password change rejection | Working | Directs user to Google account settings |
| Rate limiting | Working | Separate login, registration, sync, and AI rate limits |
| HttpOnly auth cookie | Working | Cookie utilities are implemented |
| Bearer token authentication | Working | Middleware accepts bearer or cookie token |
| Role middleware | Implemented | Available but route-level role checks mostly rely on frontend routing |
| Admin email/password signup | Partially implemented | The users schema supports admin, but Google sync validation excludes admin |

### 5.3 Student Onboarding

| Feature | Route | Status | Notes |
|---|---|---|---|
| Student questionnaire | `/onboarding` | Working | Multi-field onboarding persisted in Supabase |
| Onboarding status gate | `/dashboard` and student routes | Working | Redirects incomplete students to onboarding |
| Skill suggestions | `/onboarding` | Working | Skill catalog suggestions from backend |
| Field/interested-skills response | `/onboarding` | Working | Supabase-backed response |

### 5.4 Student Dashboard

| Feature | Route | Status | Notes |
|---|---|---|---|
| Dashboard welcome and readiness stats | `/dashboard` | Working | Uses the merged skill profile |
| Skill-gap summary | `/dashboard` | Working | Skill profile-based |
| Recommended opportunities | `/dashboard` | Working | Live Supabase opportunities plus matching engine |
| Recommended courses | `/dashboard` | Partially working | Course catalog remains mock data |
| Career tool shortcuts | `/dashboard` | Working | Links to implemented student tools |
| Notifications shortcut | Sidebar/header surfaces | Partially working | Seeded notification content with persisted read state |
| Messages shortcut | Sidebar/header surfaces | Working | Real conversation list |

### 5.5 Skill Assessments

| Feature | Route | Status | Notes |
|---|---|---|---|
| Self-rating assessment | `/skill-assessment` | Working, legacy/partial | UI exists; current flow directs to dynamic tests |
| Static skill-test catalog | `/skill-tests` | Working | Hardcoded test metadata and questions |
| Static test attempt | `/skill-tests/:testId` | Working | Browser-side grading with backend persistence |
| Static test result | `/skill-tests/:testId/result` | Working | Persisted where backend is reachable |
| Dynamic assessment question bank | `/skill-tests/dynamic/run` | Working, environment-dependent | Requires assessment questions in Supabase |
| Dynamic test submission | `/skill-tests/dynamic/run` | Working | Server-side answer-key grading |
| Per-level result breakdown | `/skill-tests/dynamic/summary` | Working | Beginner/intermediate/advanced breakdown |
| AI latest-run analysis | Skill test summary | Environment-dependent | Requires a configured AI provider |
| Skill-test history | `/skill-tests` | Working | Supabase source merged with local cache |
| Assessment timer | Dynamic/static test runs | Working | UI timer and submission flow |
| Proctoring hooks | Dynamic test run | Partially working | Camera/proctoring hooks exist; not a complete remote-proctoring system |

### 5.6 Skill Profile and Gap Analysis

| Feature | Route | Status | Notes |
|---|---|---|---|
| Consolidated skill profile | `/skills` | Working | Supabase entries merged over frontend self-rating/demo base |
| Trust-level ladder | `/skills`, `/portfolio`, `/employer-trust` | Working | Self-declared, test-verified, project-verified |
| Skill graph | `/skill-profile/graph` | Working | Uses merged skill profile |
| Gap report | `/skill-profile/gap-report` | Working | Uses current and required scores |
| Target-role gap | `/skill-gap` | Working | Uses four mock career-role definitions |
| Career readiness percentage | `/career-path`, dashboard | Working | Deterministic profile-to-role calculation |
| Career Digital Twin projection | `/career-twin` | Working as an estimate | Clearly labeled projection, not guaranteed |
| Explainable skill evidence | `/portfolio`, `/skills` | Working | Evidence panel trust levels and dates |

### 5.7 Career Guidance and Learning

| Feature | Route | Status | Notes |
|---|---|---|---|
| Career-role ranking | `/career-path` | Working | Uses mock role catalog and real profile |
| Selected career target | `/career-path` | Working | Supabase-backed target role |
| Career roadmap UI | `/career-path` | Partially working | Roadmap only marks the current-skills step |
| AI career chat | `/ai-advisor` | Environment-dependent | Gemini/Groq/OpenRouter; conversation history persisted |
| AI skill roadmap | `/learning-paths` | Environment-dependent | Generated roadmap content depends on AI provider |
| Latest assessment analysis | `/skill-tests` | Environment-dependent | Uses results and configured AI provider |
| RAG knowledge grounding | Backend AI advisor | Environment-dependent | Requires migration and knowledge seeding |
| Recommended learning paths | `/learning-paths` | Working | Deterministically generated from skill gaps |
| Learning module progress | `/learning-paths` | Working | Supabase-backed completed-module count |
| Learning study screen | `/learning-paths/study` | Working | Module resources are frontend data |
| Industry-created skill programs | `/learning-paths`, `/industry/skill-programs` | Working/partial | Backend-created programs plus frontend seed programs |
| Course catalog | `/courses` | Partially working | Frontend mock catalog |
| Course detail | `/courses/:courseId` | Partially working | Frontend mock data and live enrollment state |
| Course enrollment | `/courses`, `/courses/:courseId` | Working | Supabase-backed enrollment table |
| Syllabus download | Course detail | UI only | The button has no file or download handler |

### 5.8 Proof of Skill

| Feature | Route | Status | Notes |
|---|---|---|---|
| Coding challenge screen | `/proof-of-skill` | Working as demo | One hardcoded challenge |
| Timer | `/proof-of-skill` | Working | UI countdown |
| Run tests | `/proof-of-skill` | Not genuinely executing code | Scores based on substantive text change and randomness |
| Submit challenge | `/proof-of-skill` | Not genuinely verified | Updates skill profile only for substantive scores; no real code execution |
| Project-verified trust level | `/proof-of-skill` | Partially working | Profile trust update is implemented, but verification itself is mocked |

### 5.9 Digital Portfolio

| Feature | Route | Status | Notes |
|---|---|---|---|
| Portfolio view | `/portfolio` | Working | Supabase-backed portfolio |
| Portfolio basics editing | `/portfolio/edit` | Working | Headline, bio, avatar, institution, graduation |
| Avatar upload | `/portfolio/edit` | Working | Multer plus Supabase Storage |
| Avatar removal | `/portfolio/edit` | Working | Backend metadata update/delete behavior |
| Projects CRUD | `/portfolio/manage` | Working | Supabase-backed |
| Certifications CRUD | `/portfolio/manage` | Working | Supabase-backed |
| Certification file upload | `/portfolio/manage` | Working | Requires Storage bucket and migration |
| Internship CRUD | `/portfolio/manage` | Working | Supabase-backed |
| Achievement CRUD | `/portfolio/manage` | Working | Supabase-backed |
| Public portfolio/passport | `/passport/:userId` | Working | Public API and public route |
| Portfolio completeness | Matching engine | Working | Field-by-field completeness calculation |
| Resume/CV upload | Profile/portfolio | Not implemented | Documented in completeness fallback but no model/upload |

### 5.10 Certificate Verification

| Feature | Route | Status | Notes |
|---|---|---|---|
| Uploaded certificate status | `/portfolio` | Working | unverified, pending, verified, rejected |
| Manual admin review queue | `/admin/certificate-review` | Working | Lists certificates with uploaded files |
| Approve certificate | `/admin/certificate-review` | Working | Writes reviewer and timestamp |
| Reject certificate | `/admin/certificate-review` | Working | Writes status and timestamp |
| Automated issuer verification | Global | Not implemented | UI explicitly says planned |
| QR verification | Global | Not implemented | UI explicitly says planned |

### 5.11 Opportunities and Matching

| Feature | Route | Status | Notes |
|---|---|---|---|
| Live opportunity listings | `/internships` | Working | Supabase opportunities |
| Opportunity detail | `/internships/:jobId` | Working | Shared opportunity store |
| Opportunity search/filter | `/internships` | Working | Frontend filtering |
| Save opportunity | `/internships` | Working | Supabase-backed IDs with local fallback |
| Apply to opportunity | `/internships/:jobId` | Working | Supabase application, duplicate check |
| Application history | `/applications` | Working | Backend plus local fallback |
| Match percentage | Listings/detail/breakdown/dashboard | Working with estimates | Shared deterministic engine |
| Explainable match breakdown | `/match-breakdown/:jobId` | Working | Skill, education, location, profile dimensions |
| Recruiter opportunity posting | `/industry/opportunities/create` | Working | Backend validation and persistence |
| Opportunity status management | `/industry/opportunities` | Working | Active/draft/closed status behavior |
| Company-profile gate | Industry routes | Working | Requires a saved company name |

### 5.12 Industry Recruitment

| Feature | Route | Status | Notes |
|---|---|---|---|
| Industry dashboard | `/industry/dashboard` | Working | Uses real opportunities, applications, pipeline |
| Company onboarding | `/industry/onboarding` | Working | Supabase company profile, optional logo |
| Company profile edit | `/industry/profile` | Working | Backend with local fallback |
| Applicant pipeline | `/industry/applications` | Working | Real applications for owned opportunities |
| Recruiter stage movement | `/industry/applications` | Partially working | Real entries update applications; move failures are not always surfaced |
| Candidates list | `/industry/candidates` | Working | Real applicants only |
| Candidate detail | `/industry/candidates/:candidateId` | Working | Real applicant profile |
| Contact candidate | Candidate/pipeline surfaces | Working | Starts real conversation |
| Industry skill programs | `/industry/skill-programs` | Working/partial | Backend-created plus frontend seed programs |
| Industry settings | `/industry/settings` | UI with available settings | Verify against profile/account behavior; limited scope |
| Interview scheduling | Pipeline/settings/details | Not implemented | No scheduling model or API |
| Rejection reason workflow | Pipeline | UI partially present | Status exists; detailed rejection reasons absent |

### 5.13 Messaging

| Feature | Route | Status | Notes |
|---|---|---|---|
| Student conversation inbox | `/messages` | Working | Real conversation records |
| Industry conversation inbox | `/industry/messages` | Working | Real conversation records |
| Start conversation after application | Auto/application | Working | Backend creates conversation |
| Start conversation from candidate detail | Industry UI | Working | Calls conversation start API |
| Send text message | Both inboxes | Working | Supabase persisted |
| Receive text message | Both inboxes | Working | Reload-driven; no real-time subscription |
| Read/unread state | Both inboxes | Working | Per participant |
| Conversation search | Both inboxes | Working | Frontend text filtering |
| Real-time message updates | Both inboxes | Not implemented | No Supabase realtime subscription/push |
| Search in conversation | Both inboxes | UI only | Button is disabled |
| More-conversation options | Both inboxes | UI only | Button is disabled |
| Attachments | Both inboxes | UI only | Button is disabled |
| Push/email message alerts | Global | Not implemented | No messaging notification generation |

### 5.14 Notifications

| Feature | Route | Status | Notes |
|---|---|---|---|
| Notification list | `/notifications` | Partially working | Six seed notifications remain in frontend data |
| Mark one notification read | `/notifications` | Working | Persisted read-state table/local fallback |
| Mark all read | `/notifications` | Working | Persisted |
| Notification preferences | `/settings` | Working | Supabase-backed with local fallback |
| Event-generated notifications | Global | Not implemented | Read-state exists, but application/assessment events do not generate new notifications |
| Push/browser notifications | Global | Not implemented | No push subscription or service worker |
| Email/SMS delivery | Global | Not implemented | Preferences are stored but delivery is not performed |

### 5.15 Student Profile and Settings

| Feature | Route | Status | Notes |
|---|---|---|---|
| Profile basics view | `/settings` | Working | Portfolio data |
| Degree/branch/graduation settings | `/settings` | Working | Stored in notification/preferences state |
| Preferred location | `/settings` | Working | Used by matching engine |
| Notification preferences | `/settings` | Working | Supabase-backed/local fallback |
| Password change | `/settings` | Working | Legacy password accounts |
| Direct name/email editing | `/settings` | Not implemented | Profile fields are read-only or portfolio-based |

### 5.16 Institution Admin

| Feature | Route | Status | Notes |
|---|---|---|---|
| Admin dashboard | `/admin/dashboard` | Partially working | Mock student roster and pipeline/opportunity mix |
| Student management | `/admin/students` | Not live | Uses frontend mock candidate roster |
| Student detail | `/admin/students` | Not live | Mock-backed |
| Skill analytics | `/admin/skill-analytics` | Not live | Mock supply/gap data; opportunity data can be live |
| Certificate review | `/admin/certificate-review` | Working | Live Supabase certificate queue |
| Institution-to-student real data | Admin portal | Not implemented | No real institution roster/assignment model |
| Academic cohort management | Admin portal | Not implemented | No cohort tables/API |
| Placement reports/export | Admin portal | Not implemented | UI may present summary values only |

### 5.17 Faculty/Academician

| Feature | Route | Status | Notes |
|---|---|---|---|
| Faculty dashboard | `/academician/dashboard` | Not live | Frontend mock candidate subset |
| Student detail | `/academician/students/:studentId` | Not live | Frontend mock candidate detail |
| Advisor-assignment model | Backend/database | Not implemented | No faculty/student assignment table |
| Real advisee filtering | Faculty portal | Not implemented | First four mock candidates are used |

## 6. Matching Engine Assessment

The shared engine is implemented and used by listing, detail, dashboard, career tools, and industry candidate surfaces.

Default dimensions:

- Skills: 40%
- Education: 15%
- Projects: 10%
- Certifications: 10%
- Experience: 10%
- Location: 5%
- Other/profile completeness: 10%

Working aspects:

- Real skill scores are compared against opportunity requirements
- Real education fields are used for parseable degree/year criteria
- Real location preference is compared against opportunity location
- Real portfolio and profile completeness is part of the "other" dimension
- Missing skills drive "best next action"

Limitations:

- Projects default to a mock baseline if no evidence array is available
- Certifications default to a mock baseline in the engine
- Experience defaults to 40% unless an internship flag exists
- Custom eligibility text trusts the recruiter-posted flag
- Project/certification/experience evidence is not fully represented by a complete matching data model

## 7. Backend API Inventory

### Auth

- `POST /api/auth/register`
- `POST /api/auth/login`
- `POST /api/auth/sync`
- `POST /api/auth/logout`
- `GET /api/auth/me`
- `POST /api/auth/change-password`

### Assessments

- `GET /api/assessments/skill-tests/results`
- `POST /api/assessments/skill-tests/:testId/submit`
- `GET /api/assessments/skill-profile`
- `POST /api/assessments/skill-profile/upsert`
- `GET /api/assessments/dynamic-tests/:skillName`
- `POST /api/assessments/dynamic-tests/:skillName/submit`

### AI Advisor

- `GET /api/ai-advisor/history`
- `DELETE /api/ai-advisor/history`
- `POST /api/ai-advisor/ask`
- `POST /api/ai-advisor/roadmap`
- `GET /api/ai-advisor/analyze-latest-run`

### Student State

- target role
- learning progress
- notification preferences
- notification read state
- course enrollments
- saved opportunities

### Portfolio

- public portfolio
- portfolio basics
- avatar upload/removal
- projects CRUD
- certifications CRUD
- certification file upload
- pending certification review
- certification review decision
- internships CRUD
- achievements CRUD

### Applications

- list applications
- apply
- recruiter status update

### Messaging

- list conversations
- start conversation
- send message
- mark conversation read

### Industry

- company profile
- company logo upload
- posted opportunities
- recruiter-owned opportunities
- opportunity status
- applications for owned opportunities
- candidate list and detail
- pipeline overrides
- skill programs

### Onboarding

- onboarding status
- skill suggestions
- get/submit onboarding response

## 8. Database and Migration State

The SQL files cover a substantial data model:

- users
- skill test results
- skill profile
- AI skill analyses
- assessment question bank
- target role
- learning progress
- portfolio basics/projects/certifications/internships/achievements
- applications
- course enrollments
- notification preferences/read state
- company profiles
- opportunities
- pipeline state
- skill programs
- conversations and messages
- unread state
- AI advisor memory
- RAG knowledge base

There are multiple migration files, and the README does not list every one in the recommended execution order. Migrations should be applied deliberately, not assumed to be automatically deployed.

Known setup dependencies:

- Supabase project and service role key
- Storage buckets for avatars, certificates, and company logos
- Assessment question CSV import
- RAG knowledge-base migration and seeding
- JWT secret
- Optional AI provider credentials
- Frontend and backend environment variables

## 9. Cross-Role Working Paths

### Student-to-recruiter loop

1. Student registers and completes onboarding.
2. Student completes assessments or dynamic tests.
3. Skill profile and trust levels are updated.
4. Student browses and matches against real Supabase opportunities.
5. Student applies.
6. Recruiter sees the applicant.
7. Recruiter changes pipeline status.
8. Student sees the updated application status.
9. Recruiter and student exchange real text messages.

### Portfolio verification loop

1. Student adds projects, certifications, and evidence.
2. Student uploads a certificate file.
3. Certificate moves to pending review.
4. Institution administrator approves or rejects it.
5. Verification status appears on the student portfolio/trust layer.

### AI advice loop

1. Backend loads student context and conversation history.
2. RAG optionally retrieves relevant knowledge.
3. Gemini or fallback provider generates an answer.
4. User/assistant turns are persisted.

## 10. Known Defects and Risks

### High importance

1. **Mock-backed institution/faculty features**
   - Admin and faculty dashboards do not operate on a real enrolled student roster.
   - Analytics can show misleading numbers derived from fake candidates.

2. **Mock-backed course catalog**
   - Course content is static frontend data.
   - Enrollment persistence is real, but the source catalog is not.

3. **Proof-of-skill challenge is not real code execution**
   - It evaluates text changes and randomness rather than running hidden tests.

4. **No real-time messaging**
   - Messages refresh on actions and page loads, but no live subscriptions or push notifications exist.

5. **Silent stage-update fallback**
   - Recruiter pipeline real-entry updates catch backend failures and still return success-shaped UI behavior.
   - Offline/stale behavior should be explicit rather than silently accepted.

### Medium importance

1. **Offline local fallbacks can become stale or false success**
   - Several services continue to return local-only records after backend failures.
   - Offline-created applications and programs are not guaranteed to sync later.

2. **Notifications are seed content**
   - Read state is real, but notifications are not generated from application or pipeline events.

3. **Matching engine has mock dimensions**
   - Projects, certifications, and experience contain fallback assumptions.

4. **Static and dynamic assessment models coexist**
   - Static tests use frontend answer keys.
   - Dynamic tests use Supabase.
   - Profile merge logic can become inconsistent if local and backend history differ.

5. **Google/OAuth role setup is limited**
   - Signup validation accepts student, academician, and industry for OAuth, not admin.

6. **Migration setup is manual and incomplete in docs**
   - Supabase Storage buckets and migration sequence are not fully automated.

### Lower importance

1. Large frontend bundle (1.35 MB minified)
2. No automated tests
3. Search/filter features are mostly client-side
4. No export/reporting features
5. Course syllabus PDF download is a dead button
6. Message search-in-thread and more-options controls are intentionally disabled

## 11. Security and Reliability Review

### Good practices present

- Passwords are bcrypt hashed
- JWT secret is required
- AI keys are called from backend only
- HttpOnly cookie support
- Authentication middleware
- Login/register/sync/AI rate limiters
- CORS allowlist
- Upload size/request JSON limits
- Ownership checks in applications, opportunities, and portfolio controllers

### Gaps

- No live test of Supabase Row-Level Security policies
- No formal automated authz test suite
- localStorage still stores legacy user/token data
- Supabase anon key is expected in frontend configuration
- No CSRF token mechanism beyond same-site credential design
- Certificate and avatar storage security depends on bucket configuration
- Upload MIME/format validation should be verified against actual backend code and bucket rules
- Dependency audit reported vulnerable packages in initial broad install output, although a production-only audit returned no production vulnerabilities

## 12. Dependency and Package Notes

After dependency installation:

- Root audit: 2 critical vulnerabilities in initial audit output
- Frontend audit: 6 vulnerabilities
- Backend audit: 9 vulnerabilities
- Production-only audit: no vulnerabilities reported

This result should be interpreted carefully: the initial package-manager audit included development dependencies and the reported totals differed between package trees. Re-run a clean package-level audit before release.

## 13. What Is Clearly Working

- Frontend build
- Backend syntax
- Authentication flows with valid environment configuration
- Student onboarding and role gate
- Student skill profile and tests
- Dynamic Supabase-backed assessments
- Portfolio CRUD
- Public passport
- Certificate upload and manual review
- Live opportunity posting/discovery
- Live applications and recruiter status updates
- Real recruiter-owned applicant lists
- Shared skill matching engine
- Real student/recruiter text conversations
- AI chat/roadmap/analysis with provider configuration
- Learning progress
- Saved opportunities
- Notification preferences and read state

## 14. What Is Not Working or Incomplete

- Real institution and faculty student rosters
- Real course catalog/provider content
- Genuine challenge code execution
- Real-time messaging
- Message attachments
- Scheduled interviews
- Automated certificate/issuer verification
- Email/SMS/push notification delivery
- Event-generated notifications
- Resume/CV upload
- Syllabus PDF download
- Academic cohort and assignment management
- Placement/export reporting
- Automated test coverage
- Complete live database verification

## 15. Recommended MVP Completion Order

1. Apply and verify every Supabase migration against one clean test database.
2. Configure Storage buckets and RLS policies.
3. Replace mock institution/faculty rosters with real students/cohort assignment tables.
4. Replace the mock course catalog or remove the course feature from MVP.
5. Implement real challenge execution in a secure isolated runner.
6. Add interview scheduling and application status reason fields.
7. Remove false success behavior from offline fallbacks.
8. Add real-time Supabase message subscriptions.
9. Generate notifications from real application/pipeline/portfolio events.
10. Add automated certificate issuer verification or label manual verification clearly.
11. Add backend API integration tests and frontend smoke/E2E tests.
12. Add CI build, test, migration, and audit checks.
13. Optimize frontend bundle splitting.

## 16. Overall Readiness Rating

- **Frontend implementation:** Good MVP breadth
- **Core backend implementation:** Good for current feature set
- **Database implementation:** Substantial but migration/environment-dependent
- **Cross-role live data:** Partially complete
- **Institution/faculty readiness:** Mostly prototype
- **AI features:** Implemented but external-provider-dependent
- **Production readiness:** Not yet verified
