# API Reference

Base URL (local): `http://localhost:5000/api`  
Health Check: `GET /api/health` -> `{ "status": "ok" }`

Most endpoints require `Authorization: Bearer <jwt_token>` via `authMiddleware`.

---

## 1. Authentication (`/api/auth`)

| Method | Endpoint | Auth | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/register` | Public (rate-limited) | Register a new user |
| `POST` | `/login` | Public (rate-limited) | Authenticate and receive JWT |
| `POST` | `/sync` | Bearer | Sync Supabase user with backend |
| `POST` | `/logout` | Public | Log out current session |
| `GET` | `/me` | Bearer | Get current authenticated user |
| `POST` | `/change-password` | Bearer | Update user password |

---

## 2. Assessments & Skills (`/api/assessments`, `/api/skills`)

| Method | Endpoint | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/assessments/skill-tests/results` | Bearer | Get student's skill test results |
| `POST` | `/assessments/skill-tests/:testId/submit` | Bearer | Submit skill test answers |
| `GET` | `/assessments/skill-profile` | Bearer | Get student's skill profile |
| `POST` | `/assessments/skill-profile/upsert` | Bearer | Create or update skill profile entry |
| `GET` | `/assessments/dynamic-tests/:skillName` | Bearer | Fetch dynamic test for a skill |
| `POST` | `/assessments/dynamic-tests/:skillName/submit` | Bearer | Submit dynamic test |
| `GET` | `/skills/trending` | Bearer | Get trending skills |

---

## 3. AI Career Advisor (`/api/ai-advisor`)

| Method | Endpoint | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/history` | Bearer | Get AI advisor conversation history |
| `DELETE` | `/history` | Bearer | Clear conversation history |
| `POST` | `/ask` | Bearer (rate-limited) | Ask the Gemini-backed career advisor |
| `POST` | `/roadmap` | Bearer (rate-limited) | Generate a personalized skill roadmap |
| `GET` | `/analyze-latest-run` | Bearer (rate-limited) | Analyze latest skill assessment run |

---

## 4. Proctoring (`/api/proctoring`)

| Method | Endpoint | Role | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/active` | `student` | Get active proctoring session |
| `GET` | `/summary/:testId` | `student`, `admin`, `industry` | Get proctoring summary for a test |
| `POST` | `/start` | `student` | Start a proctoring session |
| `POST` | `/violation` | `student` | Log a proctoring violation |
| `POST` | `/events` | `student` | Log a proctoring event |
| `POST` | `/finish` | `student` | Finish a proctoring session |

---

## 5. Resume & Mock Interviews (`/api/resume`, `/api/interview`)

| Method | Endpoint | Auth / Role | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/resume/list` | `student` | List uploaded resumes |
| `POST` | `/resume/upload` | `student` | Upload PDF/DOCX resume (`multipart/form-data`) |
| `POST` | `/resume/analyze` | `student` | Run AI analysis on uploaded resume |
| `POST` | `/interview/start` | - | Start a mock interview session |
| `GET` | `/interview/active` | - | Get active interview session |
| `GET` | `/interview/history` | - | Get past interview sessions |
| `POST` | `/interview/:sessionId/answer` | - | Submit an interview answer |
| `POST` | `/interview/:sessionId/finish` | - | Finish interview session |
| `POST` | `/interview/:sessionId/score` | - | Score completed interview |
| `GET` | `/interview/:sessionId` | - | Get interview session details |

---

## 6. Portfolio (`/api/portfolio`)

| Method | Endpoint | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/public/:userId` | Public | View public shareable portfolio |
| `GET` | `/` | Bearer | Get authenticated user's portfolio |
| `POST` | `/init` | Bearer | Initialize portfolio |
| `POST` | `/basics` | Bearer | Save portfolio basic info |
| `POST` | `/avatar` | Bearer | Upload avatar (`multipart/form-data`) |
| `DELETE` | `/avatar` | Bearer | Remove avatar |
| `POST/PATCH/DELETE` | `/projects`, `/projects/:id` | Bearer | Manage portfolio projects |
| `POST/PATCH/DELETE` | `/certifications`, `/certifications/:id` | Bearer | Manage certifications |
| `POST` | `/certifications/:id/file` | Bearer | Upload certificate file |
| `GET` | `/certifications/pending-review` | Bearer | List certifications pending admin review |
| `PATCH` | `/certifications/:id/review` | Bearer | Approve or reject a certification |
| `POST/PATCH/DELETE` | `/internships`, `/internships/:id` | Bearer | Manage internships |
| `POST/PATCH/DELETE` | `/achievements`, `/achievements/:id` | Bearer | Manage achievements |

---

## 7. Industry, Applications & Messages

### Industry (`/api/industry`)
- `GET/POST /company-profile`, `POST /company-profile/logo`
- `GET /opportunities`, `GET /my-opportunities`, `POST /opportunities`, `PATCH /opportunities/:id/status`
- `GET /applications`, `GET /candidates`, `GET /candidates/:candidateId`
- `GET/POST /pipeline-overrides`, `GET/POST /skill-programs`

### Applications (`/api/applications`) & Messages (`/api/messages`)
- `GET /applications`, `POST /applications`, `PATCH /applications/:id/status`
- `GET /messages`, `POST /messages/start`, `POST /messages/send`, `POST /messages/read`

---

## 8. Courses, Onboarding & Student State

- **Courses (`/api/courses`):** `GET /`, `GET /:id`, `GET /enrollments`, `POST /enroll` (`student`), `POST /scrape` (`admin`), `POST /refresh` (`admin`)
- **Onboarding (`/api/onboarding`):** `GET /status`, `GET /skills`, `GET /`, `POST /`
- **Student State (`/api/student`):** `GET/POST /target-role`, `GET/POST /learning-progress`, `GET/POST /notification-preferences`, `GET/POST /notification-read-state`, `GET/POST /enrollments`, `GET/POST /saved-opportunities`, `DELETE /saved-opportunities/:opportunityId`

---

## Error Responses

Standard JSON error format:
```json
{
  "error": "Descriptive error message"
}
```
Common status codes: `400` (Bad Request), `401` (Unauthorized), `403` (Forbidden / Role mismatch), `404` (Route or resource not found), `429` (Rate limit exceeded), `500` (Internal server error).
