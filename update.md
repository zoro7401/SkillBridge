# SkillBridge Codebase Update

## 1. Project Overview

SkillBridge is a role-based career and skill intelligence platform that connects:

- **Students**: build skill profiles, take assessments, identify gaps, follow learning paths, build portfolios, and apply to opportunities.
- **Industry recruiters**: create company profiles, post opportunities, review applicants, manage pipeline stages, message students, and create skill programs.
- **Academicians**: view a student roster and individual student skill information.
- **Institution administrators**: review institution-level analytics, student lists, skill demand/supply, and certificate verification requests.

The repository contains a React single-page application, an Express API, and Supabase/Postgres persistence.

**Main implementation areas**

- Email/password and Google OAuth authentication
- Role-based routing and onboarding gates
- Student self-assessment and dynamic skill tests
- Supabase-backed skill profiles
- Target-role gap analysis and career readiness
- Course, learning-progress, and saved-opportunity state
- Digital portfolio and public portfolio passport
- Certificate file upload and admin review
- Opportunity posting and student applications
- Recruiter pipeline management
- Real student/recruiter conversations
- Gemini/Groq/OpenRouter AI advisor integrations with RAG
- Institution, faculty, and industry dashboards

## 2. Repository Structure

```text
SkillBridge/
|-- README.md
|-- codeU.md
|-- package.json
|-- render.yaml
|-- update.md
|-- backend/
|   |-- package.json
|   |-- testSupabase.js
|   |-- scripts/
|   |   |-- applyMigration.js
|   |   `-- seedAdvisorKnowledge.js
|   `-- src/
|       |-- index.js
|       |-- config/
|       |   `-- supabase.js
|       |-- controllers/
|       |-- routes/
|       |-- middleware/
|       |-- validators/
|       |-- utils/
|       `-- database/
|-- frontend/
|   |-- index.html
|   |-- package.json
|   |-- vite.config.js
|   |-- tailwind.config.js
|   |-- postcss.config.js
|   |-- vercel.json
|   |-- public/
|   `-- src/
|       |-- App.jsx
|       |-- main.jsx
|       |-- assets/
|       |-- components/
|       |-- config/
|       |-- context/
|       |-- hooks/
|       |-- lib/
|       |-- pages/
|       |-- services/
|       |-- styles/
|       `-- utils/
`-- docs/
    |-- PRODUCT_FEATURE_DOCUMENTATION.md
    `-- project-flowchart.png
```

## 3. Technology Stack

### Frontend

- React 18
- Vite 5
- React Router 6
- Tailwind CSS 3
- Supabase JavaScript SDK
- Framer Motion
- Phosphor Icons
- Browser `localStorage` as a fallback/cache in several migrated services

### Backend

- Node.js with ES modules
- Express 4
- Supabase/Postgres
- Supabase Auth
- JWT with HttpOnly cookies
- bcryptjs
- Multer for image/document uploads
- express-rate-limit
- compression
- CORS
- Google Gemini, Groq, and OpenRouter provider support

### Infrastructure

- Backend deployment: Render through `render.yaml`
- Frontend deployment: Vercel through `frontend/vercel.json`
- Supabase Storage: used for avatars, company logos, and certificate files
- Supabase pgvector: used for AI advisor RAG retrieval

## 4. Root and Workspace Commands

The root `package.json` provides a unified workspace workflow:

- `npm run dev` - runs backend and frontend concurrently
- `npm run dev:frontend` - starts Vite
- `npm run dev:backend` - starts the Express server with nodemon
- `npm run build` - creates the frontend production build
- `npm start` - runs backend and frontend preview together
- `npm run install:all` - installs root, frontend, and backend dependencies

Default local ports:

- Frontend: `http://localhost:5173`
- Backend: `http://localhost:5000`

## 5. Backend Architecture

### Entry Point

`backend/src/index.js` creates the Express application and mounts:

| API prefix | Module |
| --- | --- |
| `/api/auth` | Registration, login, logout, session sync, password change |
| `/api/assessments` | Test results, skill profile, dynamic assessment questions |
| `/api/ai-advisor` | AI advisor history, roadmap, analysis, RAG chat |
| `/api/student` | Target role, learning progress, preferences, read state, enrollments, saved opportunities |
| `/api/portfolio` | Portfolio CRUD, public passport, uploads, certificate review |
| `/api/applications` | Student applications and application-status updates |
| `/api/messages` | Real conversation and message operations |
| `/api/industry` | Company, opportunities, candidates, pipeline, and programs |
| `/api/onboarding` | Student onboarding questionnaire |

Additional global behavior:

- CORS allow-list with configurable `FRONTEND_URL`
- JSON request limit of 4 MB for base64 company logos
- Compression middleware
- Trust-proxy configuration
- Health endpoint at `/api/health`
- Central 404 and 500 handlers

### Backend Modules

- **config**: Supabase client initialization
- **controllers**: Request validation and database/provider integration
- **routes**: Express endpoint and middleware definitions
- **middleware**: JWT/Supabase auth and rate limits
- **validators**: Auth field and password validation
- **utils**: Cookie, user-ID resolution, and embedding helpers
- **database**: SQL schemas, migrations, seed, and import support
- **scripts**: Migration execution and advisor knowledge seeding

## 6. Authentication and Authorization

### Supported Authentication Methods

1. **Email/password**
   - Passwords are hashed with bcryptjs.
   - JWT payload contains user ID, email, and role.
   - A 7-day `auth_token` HttpOnly cookie is used.

2. **Google OAuth via Supabase**
   - The selected role is stored temporarily before redirect.
   - Supabase session is synchronized with the local `users` table through `/api/auth/sync`.

`authMiddleware` supports both JWT and Supabase access tokens. Legacy JWT verification is attempted first; Supabase validation is used as a fallback.

### Roles

The database and application recognize:

- `student`
- `industry`
- `academician`
- `admin`

Only student, academician, and industry accounts can self-register. Admin accounts must be assigned directly in the database.

### Route Protection

The frontend has:

- `ProtectedRoute` for authentication and allowed-role checks
- `StudentOnboardingGate` for first-time student onboarding
- `IndustryProfileGate` for recruiter company-profile setup

The backend rate limits login, registration, session sync, and AI advisor calls.

## 7. Frontend Structure

### Application Entry

- `main.jsx` mounts React and the error boundary.
- `App.jsx` owns all public, student, industry, admin, and academician routes.
- `AuthContext.jsx` restores and synchronizes user sessions.
- `DashboardLayout.jsx` provides sidebar and messaging shell layouts.

### Pages

#### Public

- Landing
- Login
- Signup role selection
- Portal pending
- Public portfolio passport
- Not found

#### Student

- Student onboarding
- Dashboard
- Course catalog and course detail
- Digital portfolio and portfolio editor/manager
- Skill assessment
- Static and dynamic skill tests
- Test result and test summary
- My skills
- Skill gap
- Career path
- AI career advisor
- Skill-profile gap report and graph
- Recommended learning paths and study view
- Internship/job listings and detail
- Application tracker
- Messages and notifications
- Profile settings
- Proof-of-skill challenges
- Explainable match breakdown
- Career digital twin
- Employer trust layer

#### Industry

- Industry onboarding
- Company profile
- Industry dashboard
- Post/manage opportunities
- Applicant pipeline
- Candidate list and candidate detail
- Messages
- Skill programs
- Industry settings

#### Admin

- Institution dashboard
- Student management
- Skill analytics
- Certificate review

#### Academician

- Faculty dashboard
- Individual student detail

## 8. Core Feature Groups

### 8.1 Student Onboarding

The onboarding questionnaire persists:

- Field of study
- Confident skills
- Struggle skills
- Interest types
- Highlight text

Completion is stored on the student record and gates access to protected student pages.

### 8.2 Skill Assessment

The project provides two assessment flows:

1. **Catalog/static tests** - frontend assessment data and submitted test results.
2. **Dynamic tests** - 20-question objective tests loaded from `assessment_questions` in Supabase.

Test submission stores:

- Test and skill identifiers
- Number of questions
- Correct-answer count
- Score percentage
- Passing status
- Level breakdown
- Question review data

The resulting score updates the canonical per-user/per-skill `skill_profile` record.

### 8.3 Skill Profile and Trust Model

Each skill entry contains:

- Skill name
- Current score
- Trust level
- Proficiency level
- Last-updated timestamp

Trust concepts used by the UI include self-declared, assessed, assessment-verified, and project-verified evidence.

### 8.4 Gap Analysis and Career Path

The frontend connects selected target roles to the verified skill profile and:

- Calculates readiness and missing skills
- Ranks career roles
- Builds skill-gap reports
- Displays skill-graph views
- Recommends next learning modules

Learning progress is persisted per user and skill. Static learning content remains frontend seed data.

### 8.5 Opportunity Matching

A shared matching engine calculates a 100-point score from:

| Dimension | Default weight |
| --- | --- |
| Required skill match | 40 |
| Education/eligibility | 15 |
| Projects | 10 |
| Certifications | 10 |
| Experience | 10 |
| Location | 5 |
| Profile completeness/other | 10 |

Required skills use a 50-point ownership threshold. Education, location, portfolio completeness, and preference data feed the real engine. Projects and certifications have graceful defaults where persisted evidence is absent.

The same engine is shared by listings, detail, dashboard, career-readiness, and recruiter views.

### 8.6 Digital Portfolio

Student portfolio data supports:

- Headline, bio, institution, graduation, and avatar
- Projects
- Certifications
- Internship history
- Achievements
- Public `/passport/:userId` view

Certificate files can be uploaded to Supabase Storage. Certificates move through:

- `unverified`
- `pending`
- `verified`
- `rejected`

Institution admins can review the pending queue.

### 8.7 Applications and Pipeline

Students can:

- View real opportunities
- Save opportunities
- Apply once per student/opportunity pair
- Track application status

Recruiters can:

- View applications for their own opportunities
- Update application status
- View real applicant candidates
- Override candidate pipeline stages

The student application row is the source returned to the recruiter pipeline.

### 8.8 Real Messaging

Messaging is persisted through:

- `conversations`
- `conversation_messages`
- `conversation_unread`

Conversations can be created:

- When a student applies
- When a recruiter opens contact for a student
- When one participant sends the first message

Unread state is tracked per participant.

### 8.9 Industry Skill Programs

Recruiters can create skill-development programs with:

- Title and company
- Duration
- Skills
- Weekly content

Industry programs are readable by authenticated students.

### 8.10 AI Career Advisor

The backend supports:

- Grounded career/chat answers
- Skill-roadmap generation
- Latest skill-run analysis
- Persisted chat history
- RAG retrieval from a pgvector knowledge base

Provider behavior:

1. Gemini
2. Groq fallback
3. OpenRouter provider support is configured for additional fallback/model selection

The API key remains on the backend. Requests include current student readiness context and recent conversation history.

### 8.11 Institution and Faculty Views

- Admin dashboard and skill analytics
- Student management
- Certificate review
- Faculty student roster
- Faculty student detail

Some institution/faculty views still consume frontend mock candidate data rather than the complete registered-student population.

## 9. Main Frontend Routes

### Public

| Route | Feature |
| --- | --- |
| `/` | Landing or role redirect |
| `/login` | Login |
| `/signup` | Role selection and registration |
| `/passport/:userId` | Public portfolio |
| `/portal-pending` | Unsupported/roleless portal state |
| `/onboarding` | Student questionnaire |

### Student

| Route | Feature |
| --- | --- |
| `/dashboard` | Student dashboard |
| `/courses`, `/courses/:courseId` | Course catalog/detail |
| `/portfolio`, `/portfolio/edit`, `/portfolio/manage` | Portfolio |
| `/skill-assessment` | Initial skill assessment |
| `/skill-tests`, `/skill-tests/:testId` | Skill test list/start |
| `/skill-tests/:testId/result` | Static test result |
| `/skill-tests/dynamic/run`, `/skill-tests/dynamic/summary` | Dynamic test |
| `/skills` | Skill profile |
| `/skill-gap` | Gap analysis |
| `/career-path` | Career-role ranking |
| `/ai-advisor` | AI advisor |
| `/skill-profile/gap-report`, `/skill-profile/graph` | Profile views |
| `/learning-paths`, `/learning-paths/study` | Learning |
| `/internships`, `/internships/:jobId` | Opportunity listings/detail |
| `/applications` | Application tracker |
| `/messages` | Student inbox |
| `/notifications` | Notifications |
| `/settings` | Profile preferences/settings |
| `/proof-of-skill` | Proof-of-skill challenge |
| `/match-breakdown/:jobId` | Match explanation |
| `/career-twin` | Career digital twin |
| `/employer-trust` | Employer trust view |

### Industry

| Route | Feature |
| --- | --- |
| `/industry/onboarding` | Company setup |
| `/industry/profile` | Company profile |
| `/industry/dashboard` | Industry dashboard |
| `/industry/opportunities` | Manage opportunities |
| `/industry/opportunities/create` | Create opportunity |
| `/industry/applications` | Applicant pipeline |
| `/industry/candidates` | Candidate list |
| `/industry/candidates/:candidateId` | Candidate detail |
| `/industry/messages` | Industry inbox |
| `/industry/skill-programs` | Skill programs |
| `/industry/settings` | Industry settings |

### Admin and Academician

- `/admin/dashboard`
- `/admin/students`
- `/admin/skill-analytics`
- `/admin/certificate-review`
- `/academician/dashboard`
- `/academician/students/:studentId`

## 10. Backend API Reference

### Authentication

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

- Target role GET/POST
- Learning progress GET/POST
- Notification preferences GET/POST
- Notification read state GET/POST
- Course enrollment GET/POST
- Saved-opportunity GET/POST/DELETE

All routes are rooted under `/api/student`.

### Portfolio

- Public portfolio GET
- Portfolio CRUD
- Project, certification, internship, and achievement CRUD
- Avatar upload/removal
- Certificate upload
- Pending-certificate review and certificate review decision

All user-owned routes are rooted under `/api/portfolio`.

### Applications

- `GET /api/applications`
- `POST /api/applications`
- `PATCH /api/applications/:id/status`

### Messages

- `GET /api/messages`
- `POST /api/messages/start`
- `POST /api/messages/send`
- `POST /api/messages/read`

### Industry

- Company profile GET/POST
- Company-logo upload
- Posted-opportunity and recruiter-owned-opportunity queries
- Opportunity create/status update
- Recruiter application and candidate queries
- Candidate profile
- Pipeline stage overrides
- Skill-program list/create

## 11. Database Model

Supabase/Postgres tables implemented or migrated by SQL files include:

### Identity

- `users`
- `onboarding_responses`

### Assessments

- `skill_test_results`
- `skill_profile`
- `assessment_questions`
- `ai_skill_analyses`

### Student State

- `student_target_role`
- `learning_path_progress`
- `course_enrollments`
- `notification_read_state`
- `notification_preferences`
- `saved_opportunities`

### Portfolio

- `portfolio_basics`
- `portfolio_projects`
- `portfolio_certifications`
- `portfolio_internships`
- `portfolio_achievements`

### Opportunities and Applications

- `opportunities`
- `applications`
- `pipeline_stage_overrides`
- `skill_programs`
- `company_profiles`

### Messaging

- `conversations`
- `conversation_messages`
- `conversation_unread`

### AI

- `ai_advisor_messages`
- `advisor_knowledge_base`
- `match_advisor_knowledge` RPC

SQL files cover base setup and migrations such as:

- `schema.sql`
- `assessments_schema.sql`
- `assessment_questions_schema.sql`
- `full_migration_schema.sql`
- `onboarding_schema.sql`
- `onboarding_interest_types_migration.sql`
- `matching_profile_schema.sql`
- `settings_schema.sql`
- `skill_test_level_breakdown.sql`
- `opportunity_responsibilities_schema.sql`
- `portfolio_messages_ai_certs_schema.sql`
- `rag_knowledge_base_migration.sql`
- `company_profile_size_migration.sql`

## 12. Frontend Services

The frontend service layer separates:

- API-backed services
- Local mock/catalog data
- Supabase migration adapters
- Shared matching logic

Important services include:

- `api.js`: Central fetch and auth helpers
- `assessmentService.js`, `skillTestService.js`, `assessmentQuestions`
- `skillsService.js`: Skill profile operations
- `matchingEngine.js`, `matchService.js`: Shared match calculation
- `portfolioService.js`: Portfolio and public passport data
- `applicationsService.js`, `internshipsService.js`
- `companyProfileService.js`, `opportunitiesService.js`
- `candidatesService.js`, `pipelineService.js`
- `messagesService.js`
- `notificationsService.js`, `preferencesService.js`
- `careerRoleService.js`, `learningPathsService.js`
- `institutionService.js`, `facultyService.js`

Several services preserve `localStorage` as a same-tab cache or offline fallback while Supabase is the primary persisted source.

## 13. Deployment Configuration

### Render Backend

`render.yaml` deploys the backend with:

- Root directory: `backend`
- Build: `npm install`
- Start: `npm start`
- Health check: `/api/health`

Configured environment values include Supabase credentials, JWT secret, Gemini, Groq, OpenRouter, frontend URLs, and provider model names.

### Vercel Frontend

`frontend/vercel.json` rewrites all routes to `index.html`, which supports React Router SPA navigation.

## 14. Implementation Status

| Area | Status |
| --- | --- |
| Authentication and role guards | Implemented |
| Student onboarding | Implemented |
| Skill tests and Supabase skill profile | Implemented |
| Dynamic 20-question tests | Implemented |
| Career gap and target-role analysis | Implemented |
| Learning modules and progress | Partially implemented; module content is static seed data |
| Portfolio CRUD and public passport | Implemented |
| Certificate upload and review | Implemented |
| Real opportunities and applications | Implemented |
| Student/recruiter messaging | Implemented |
| Recruiter pipeline | Implemented for real applications plus pipeline overrides |
| Company profile and skill programs | Implemented |
| AI advisor and chat history | Implemented |
| RAG knowledge retrieval | Implemented when migration and embeddings are configured |
| Shared opportunity matching engine | Implemented |
| Institution and faculty analytics | Partially implemented; some analytics still use mock candidate data |
| Forgot-password flow | Not implemented |
| Persistent original-route redirect after login | Not implemented |
| Automated test suite | No formal test suite is present in the package scripts |

## 15. Important Product and Technical Notes

- Read-only catalogs such as career roles, courses, skill tests, mock candidates, learning resources, and notifications may remain frontend seed data.
- Mutated student and recruiter state is being stored in Supabase when the corresponding migration is applied.
- The opportunity and application tables are real sources; the old internship/application seed data should not be treated as the source of truth.
- Frontend-only fallback data can remain visible when API calls fail, depending on the service implementation.
- The matching engine is shared and should be preferred over hardcoded percentage values.
- Certificate verification requires Supabase Storage configuration and migration of the certificate columns.
- RAG requires the pgvector migration and advisor knowledge seeding.
- Admin is not available through public registration.
- Cross-role data access should continue to rely on controller-level ownership checks rather than trusting the frontend role alone.
