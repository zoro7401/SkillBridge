# SkillBridge

> **AI-powered skill intelligence, proctored assessment, and explainable talent-matching platform connecting students, industry partners, and academic institutions.**

[![Node.js](https://img.shields.io/badge/Node.js-18%2B-339933?logo=node.js&logoColor=white)](https://nodejs.org/)
[![React](https://img.shields.io/badge/React-18.3-61DAFB?logo=react&logoColor=black)](https://react.dev/)
[![Express](https://img.shields.io/badge/Express-4.19-000000?logo=express&logoColor=white)](https://expressjs.com/)
[![Supabase](https://img.shields.io/badge/Supabase-PostgreSQL-3ECF8E?logo=supabase&logoColor=white)](https://supabase.com/)
[![License](https://img.shields.io/badge/License-MIT-blue.svg)](#license)

> **Hackathon Context**
> - **Event / Track:** Smart India Hackathon (SIH) 2026 — TODO: Add exact problem statement ID & theme
> - **Team:** TODO: Add team name, member names, and roles

---

## Problem Statement

Students graduate with degrees and static resumes, yet employers struggle to verify real-world skills, and learners lack clear, personalized roadmaps to close skill gaps for target roles. Existing job portals rely on keyword matching rather than verified competency, while institutions lack real-time visibility into student readiness.

## Our Solution & Key Features

**SkillBridge** bridges the gap between academia, students, and industry through verified skill assessments, AI-driven career guidance, and explainable candidate matching:

- **Proctored Skill Assessments & Dynamic Tests:** Timed skill tests with camera/vision proctoring (`@mediapipe/tasks-vision`) and violation tracking, plus dynamic per-skill tests.
- **AI Career Advisor & Roadmaps:** Multi-provider AI (Google Gemini, Groq, OpenRouter) with Tavily web search and RAG knowledge base to answer career questions, analyze test runs, and generate personalized learning roadmaps.
- **Resume Analyzer & AI Mock Interviews:** Upload PDF/DOCX resumes (`pdf-parse`, `mammoth`) for AI analysis and practice with interactive, scored mock interview sessions.
- **Digital Portfolio & Employer Trust Layer:** Students build verifiable portfolios (projects, certifications, internships, achievements) with admin certificate review and public shareable links.
- **Explainable Industry Matching & Pipeline:** Industry partners post opportunities, view explainable match breakdowns, manage applicant pipelines, and message candidates directly.
- **Role-Based Portals:** Dedicated dashboards for **Students**, **Industry Partners**, **Academicians/Faculty**, and **Admins**.

---

## Demo & Screenshots

- **Live Demo:** TODO: Add deployed Vercel / Render URLs (e.g., `https://sih-one-amber.vercel.app`)
- **Demo Video:** TODO: Add 2-minute walkthrough video link

| Student Dashboard | AI Career Advisor | Industry Pipeline |
| :---: | :---: | :---: |
| *TODO: Add screenshot* | *TODO: Add screenshot* | *TODO: Add screenshot* |

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React 18, Vite 5, React Router 6, Tailwind CSS 3, Framer Motion, Phosphor Icons |
| **Proctoring / Vision** | `@mediapipe/tasks-vision` (browser-based camera proctoring) |
| **Backend** | Node.js (ESM), Express 4, Multer, `pdf-parse`, `mammoth`, `express-rate-limit` |
| **Database & Auth** | Supabase (PostgreSQL + Auth + Storage), JWT (`jsonwebtoken`), `bcryptjs` |
| **AI & Search** | Google Gemini API, Groq API, OpenRouter API, Tavily Search API |
| **Deployment** | Vercel (Frontend), Render (Backend via `render.yaml`) |

---

## Architecture Overview

SkillBridge uses a decoupled client-server architecture:
1. **React SPA (`frontend/`)** communicates with the **Express REST API (`backend/`)** over HTTPS/JSON with JWT/Supabase authentication.
2. **Express API** orchestrates Supabase PostgreSQL queries, file parsing (resumes/logos/certificates), and multi-LLM AI pipelines (Gemini, Groq, OpenRouter, Tavily).
3. **Proctoring** runs client-side via MediaPipe Vision and streams session/violation events to `/api/proctoring`.

For full system diagrams, sequence flows, and database schema details, see [docs/ARCHITECTURE.md](file:///c:/Users/PIYUSH/Downloads/HACKATHON/SIH%202026/PROJECT/docs/ARCHITECTURE.md).

---

## Installation & Setup

### Prerequisites
- **Node.js** v18+ and **npm**
- A **Supabase** project (URL, Anon Key, Service Role Key)
- API keys for **Google Gemini**, **Groq**, **OpenRouter**, and **Tavily** (optional depending on which AI features you test)

### 1. Clone & Install Dependencies
```bash
git clone <your-repo-url>
cd PROJECT
npm run install:all
```

### 2. Configure Environment Variables
Copy `backend/.env.example` to `backend/.env` and fill in your credentials:
```bash
cp backend/.env.example backend/.env
```
Key variables in `backend/.env`:
- `PORT=5000`
- `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`
- `JWT_SECRET`
- `GEMINI_API_KEY`, `GROQ_API_KEY`, `OPENROUTER_API_KEY`, `TAVILY_API_KEY`
- `FRONTEND_URL=http://localhost:5173`

### 3. Run the Application
Start both backend (`http://localhost:5000`) and frontend (`http://localhost:5173`) concurrently from the root directory:
```bash
npm run dev
```

For detailed setup, database migrations, and troubleshooting, see [docs/SETUP.md](file:///c:/Users/PIYUSH/Downloads/HACKATHON/SIH%202026/PROJECT/docs/SETUP.md).

---

## Usage Guide

1. **Sign Up / Log In:** Choose a role (**Student**, **Industry**, **Academician**, or **Admin**) and complete onboarding.
2. **Students:** Take a proctored skill assessment, upload your resume for AI analysis, ask the AI Career Advisor for a personalized roadmap, and apply to matched opportunities.
3. **Industry Partners:** Complete company onboarding, post opportunities, review explainable candidate matches, and move applicants through the hiring pipeline.
4. **Admins / Faculty:** Review pending student certifications, monitor skill analytics, and track student readiness.

For full API endpoint documentation, see [docs/API.md](file:///c:/Users/PIYUSH/Downloads/HACKATHON/SIH%202026/PROJECT/docs/API.md).

---

## Project Structure

```text
PROJECT/
├── backend/
│   ├── scripts/          # DB migration, course scraper, RAG seeding, and smoke-test scripts
│   └── src/
│       ├── config/       # Supabase client configuration
│       ├── controllers/  # Request handlers for auth, AI advisor, assessments, industry, etc.
│       ├── database/     # SQL schemas and migrations
│       ├── middleware/   # Auth, role-based access, rate limiting
│       ├── routes/       # Express route definitions
│       ├── services/     # Course scraper and external service helpers
│       └── index.js      # Express app entry point
├── frontend/
│   └── src/
│       ├── components/   # Reusable UI components
│       ├── hooks/        # Custom hooks (auth, camera/exam proctoring, scroll reveal)
│       ├── pages/        # Role-based pages (student, industry, academician, admin, public)
│       ├── services/     # Frontend API clients and mock data
│       └── utils/        # Helpers (role redirect, avatar colors, location)
├── docs/                 # Architecture, API, Pitch, and Setup documentation
├── package.json          # Root workspace scripts (concurrently dev/start/build)
└── render.yaml           # Render deployment configuration for backend
```

---

## Team & Acknowledgements

- **TODO:** Add team member names, roles, and GitHub/LinkedIn links.
- Built for **Smart India Hackathon (SIH) 2026**.

## License

This project is licensed under the MIT License — TODO: Add a `LICENSE` file if required.
