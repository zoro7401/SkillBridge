# Local Setup & Troubleshooting Guide

## Prerequisites
- **Node.js** v18+ and **npm**
- **Supabase** project (PostgreSQL database + Auth + Storage)
- API keys for **Google Gemini**, **Groq**, **OpenRouter**, and **Tavily**

---

## Step-by-Step Setup

### 1. Install Dependencies
From the repository root (`PROJECT/`):
```bash
npm run install:all
```
This installs root (`concurrently`), `frontend/`, and `backend/` dependencies.

### 2. Configure Environment Variables
Create `backend/.env` from `backend/.env.example`:
```bash
cp backend/.env.example backend/.env
```
Fill in:
- `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`
- `JWT_SECRET`
- `GEMINI_API_KEY`, `GROQ_API_KEY`, `OPENROUTER_API_KEY`, `TAVILY_API_KEY`
- `FRONTEND_URL=http://localhost:5173`

> **Note:** Check `frontend/` for any `VITE_*` environment variables if you connect Supabase directly on the client.

### 3. Database Setup (Supabase)
Run the SQL schemas and migrations in `backend/src/database/` in your Supabase SQL Editor, or use the helper script in `backend/scripts/applyMigration.js` (verify target SQL file before running).

### 4. Seed & Utility Scripts (Optional)
In `backend/`:
- `npm run scrape:courses` — runs `scripts/scrapeCourses.js`
- `node scripts/seedAdvisorKnowledge.js` — seeds RAG knowledge base for the AI Career Advisor
- `node testSupabase.js` — verifies Supabase connectivity

### 5. Run the App
From the root directory:
```bash
npm run dev
```
- **Backend:** `http://localhost:5000` (health check: `http://localhost:5000/api/health`)
- **Frontend:** `http://localhost:5173`

---

## Troubleshooting & Common Errors

| Issue | Likely Cause | Fix |
| :--- | :--- | :--- |
| **CORS error in browser** | `FRONTEND_URL` in `backend/.env` doesn't match Vite's port | Ensure `FRONTEND_URL=http://localhost:5173` (or `5174`) and restart backend |
| **Supabase connection failed** | Missing or invalid `SUPABASE_URL` / keys | Verify keys in `backend/.env` and run `node backend/testSupabase.js` |
| **AI Advisor / Roadmap 500 error** | Missing `GEMINI_API_KEY`, `GROQ_API_KEY`, or `OPENROUTER_API_KEY` | Add valid API keys to `backend/.env` |
| **Port 5000 already in use** | Another process is using port 5000 | Change `PORT` in `backend/.env` or stop the conflicting process |
