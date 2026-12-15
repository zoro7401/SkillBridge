# SkillBridge — Hackathon Pitch & Judges' Summary

## 1. The Problem
- **Students** graduate with static resumes and unverified claims, unsure which skills to learn next for their target roles.
- **Industry Partners** waste time filtering keyword-stuffed resumes without reliable proof of hands-on competency.
- **Academic Institutions** lack real-time visibility into student skill gaps and placement readiness.

## 2. Our Solution
**SkillBridge** is an AI-powered skill intelligence, proctored assessment, and explainable talent-matching platform that connects **Students**, **Industry**, and **Academia** on one unified platform:
- **Verified Proof of Skill:** Camera-proctored assessments (`@mediapipe/tasks-vision`) and dynamic skill tests.
- **Multi-LLM Career Intelligence:** Combines Google Gemini, Groq, OpenRouter, and Tavily Search to analyze test runs, parse resumes, conduct mock interviews, and generate personalized learning roadmaps.
- **Explainable Matching:** Industry partners see *why* a candidate matches an opportunity, backed by verified test scores and admin-reviewed certifications.

## 3. Impact & Value
- **For Students:** Clear, actionable career roadmaps and verifiable digital portfolios.
- **For Employers:** Faster, higher-trust hiring with reduced screening overhead.
- **For Universities:** Data-driven curriculum and placement readiness insights.

## 4. Challenges & How We Solved Them
- **LLM Reliability & Rate Limits:** Implemented multi-model fallback chains across Groq (`GROQ_MODELS`) and OpenRouter (`OPENROUTER_MODELS`) alongside Gemini.
- **Assessment Integrity:** Built lightweight, browser-based MediaPipe vision proctoring (`useCameraProctoring`) that logs violations without requiring heavy desktop software.

## 5. Future Roadmap
- Live coding sandboxes for technical assessments.
- University ERP/LMS integration for automated credit & skill syncing.
- Mobile companion app for interview practice and notifications.

---

## 6. 2-Minute Demo Script
1. **[0:00–0:25] Hook & Problem:** Introduce SkillBridge and the trust gap between student resumes and industry hiring.
2. **[0:25–0:55] Student Flow:** Show the Student Dashboard -> launch a proctored skill test -> show MediaPipe proctoring active -> submit and view the AI-generated analysis & roadmap.
3. **[0:55–1:25] Resume & Mock Interview:** Upload a resume in `ResumeAnalyzer`, then show `InterviewPrep` scoring a mock answer.
4. **[1:25–1:50] Industry Flow:** Switch to the Industry Portal -> open an opportunity -> show **Explainable Match Breakdown** and move a candidate in the Applicant Pipeline.
5. **[1:50–2:00] Closing:** Summarize impact for students, colleges, and recruiters.
