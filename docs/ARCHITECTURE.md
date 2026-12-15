# System Architecture

This document describes the high-level architecture, component responsibilities, data flows, database schema, and third-party integrations for **SkillBridge**.

---

## 1. High-Level System Design

SkillBridge follows a **decoupled client-server architecture**:
- **Frontend (`frontend/`):** React 18 + Vite SPA with role-based routing (`student`, `industry`, `academician`, `admin`, `public`) and client-side MediaPipe proctoring.
- **Backend (`backend/`):** Node.js + Express 4 REST API handling authentication, business logic, file parsing, and AI orchestration.
- **Data & Auth Layer:** Supabase (PostgreSQL + Auth + Storage).
- **AI & Search Layer:** Google Gemini, Groq, OpenRouter, and Tavily Search.

```mermaid
flowchart LR
    User["User Browser (React + MediaPipe)"] -->|HTTPS / REST JSON| API["Express API (Node.js)"]
    API -->|SQL / Auth / Storage| Supa["Supabase (PostgreSQL)"]
    API -->|LLM Inference| Gemini["Google Gemini API"]
    API -->|Multi-Model Analysis| Groq["Groq API"]
    API -->|Roadmap Generation| OpenRouter["OpenRouter API"]
    API -->|Live Web Search| Tavily["Tavily Search API"]
```

---

## 2. Component Breakdown

### Frontend (`frontend/src/`)
- **Pages (`pages/`):**
  - `student/`: Dashboard, Skill Assessments, Dynamic Tests, Proctored Test Runner, AI Career Path, Resume Analyzer, Interview Prep, Digital Portfolio, Job Listings, Applications, Messages.
  - `industry/`: Company Onboarding, Dashboard, Post/Manage Opportunities, Applicant Pipeline, Candidate Detail, Skill Programs, Messages.
  - `academician/`: Faculty Dashboard, Student Detail.
  - `admin/`: Admin Dashboard, Certificate Review, Skill Analytics, Student Management.
  - `public/`: Landing, Login, Role Selection Signup, Public Portfolio.
- **Hooks (`hooks/`):** `useAuth`, `useCameraProctoring`, `useExamProctoring`, `useProctoring`, `useScrollReveal`.
- **Services (`services/`):** Modular API clients (`api.js`, `assessmentService.js`, `matchingEngine.js`, `portfolioService.js`, etc.).

### Backend (`backend/src/`)
- **Entry Point (`index.js`):** Configures CORS, compression, JSON body parsing (4MB limit for base64 logos), `/api/health`, and mounts 14 route modules.
- **Routes (`routes/`) & Controllers (`controllers/`):**
  - `authRoutes`: Registration, login, Supabase user sync, password change.
  - `assessmentRoutes`: Skill tests, dynamic tests, skill profile upserts.
  - `aiAdvisorRoutes`: Career Q&A, roadmap generation, latest-run analysis, conversation history.
  - `proctoringRoutes`: Start/finish proctoring sessions, log violations/events, summaries.
  - `resumeRoutes`: PDF/DOCX upload (`multer`, `pdf-parse`, `mammoth`) and AI analysis.
  - `interviewRoutes`: Interactive AI mock interviews (start, answer, finish, score).
  - `portfolioRoutes`: Projects, certifications (with admin review), internships, achievements, public portfolio.
  - `industryRoutes` & `applicationsRoutes`: Company profile, opportunities, candidate matching, pipeline stages.
  - `coursesRoutes` & `studentStateRoutes`: Course catalog, enrollments, target roles, learning progress, saved opportunities, notifications.

---

## 3. Main User Flow (Sequence Diagram)

```mermaid
sequenceDiagram
    actor Student
    participant UI as React Frontend
    participant API as Express Backend
    participant DB as Supabase DB
    participant AI as Gemini / Groq / OpenRouter

    Student->>UI: Start Proctored Skill Test
    UI->>API: POST /api/proctoring/start
    API->>DB: Create proctoring session
    Student->>UI: Complete & Submit Test
    UI->>API: POST /api/assessments/skill-tests/:testId/submit
    API->>DB: Save test results & update skill profile
    Student->>UI: Request AI Analysis & Roadmap
    UI->>API: GET /api/ai-advisor/analyze-latest-run
    API->>DB: Fetch latest test & skill profile
    API->>AI: Generate analysis & roadmap
    AI-->>API: Structured feedback & milestones
    API-->>UI: Return analysis & roadmap
```

---

## 4. Database Schema (Supabase PostgreSQL)

The schema is defined across SQL files in `backend/src/database/`:
- `schema.sql` & `full_migration_schema.sql`: Core users, profiles, applications, student state, and industry tables.
- `assessments_schema.sql`, `assessment_questions_schema.sql`, `skill_test_level_breakdown.sql`: Skill tests, questions, and level breakdowns.
- `courses_proctoring_migration.sql`: Courses, enrollments, and proctoring sessions/violations.
- `portfolio_messages_ai_certs_schema.sql`: Portfolios, projects, certifications, internships, achievements, messages, and AI advisor history.
- `resume_interview_migration.sql`: Uploaded resumes and mock interview sessions.
- `rag_knowledge_base_migration.sql`: Advisor RAG knowledge base.
- `onboarding_schema.sql` & `matching_profile_schema.sql`: Onboarding responses and candidate matching profiles.

---

## 5. Third-Party Services & APIs

| Service | Purpose |
| :--- | :--- |
| **Supabase** | PostgreSQL database, user authentication, and file storage |
| **Google Gemini** | AI Career Advisor Q&A and conversational guidance |
| **Groq** | Multi-model post-assessment analysis (`GROQ_MODELS`) |
| **OpenRouter** | Free-tier LLM fallback chain for skill roadmap generation |
| **Tavily** | Real-time web search for up-to-date career/course context |
| **MediaPipe Vision** | Client-side webcam face/gaze proctoring during assessments |
