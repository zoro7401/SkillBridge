import { supabase } from "../config/supabase.js";
import { resolveUserId } from "../utils/resolveUserId.js";
import { generateAIText } from "../utils/aiProvider.js";

const INTERVIEW_SYSTEM_PROMPT = `You are a technical & HR interviewer for SkillBridge.
Generate ~10 tailored interview questions based on the candidate's resume analysis, target role, and skill gaps.
Return ONLY a valid JSON object matching this exact schema:
{
  "questions": [
    {
      "question_text": "string",
      "question_type": "technical" | "hr",
      "difficulty": "easy" | "medium" | "hard"
    }
  ]
}

Rules:
- Include a balanced mix of "technical" and "hr" questions (roughly 7 technical, 3 hr).
- Group/order questions by difficulty: easy first, then medium, then hard.
- Target the candidate's missing skills and projects/experience from their resume.`;

function extractJsonObject(raw) {
  const cleaned = raw
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) {
    throw new Error("No JSON object found");
  }
  return JSON.parse(cleaned.slice(start, end + 1));
}

function validateQuestionsSchema(data) {
  if (!data || !Array.isArray(data.questions) || data.questions.length === 0) {
    throw new Error("Missing questions array");
  }
  const validTypes = new Set(["technical", "hr"]);
  const validDiffs = new Set(["easy", "medium", "hard"]);

  return data.questions.map((q) => {
    if (
      !q ||
      typeof q.question_text !== "string" ||
      !q.question_text.trim() ||
      !validTypes.has(q.question_type) ||
      !validDiffs.has(q.difficulty)
    ) {
      throw new Error("Invalid question item");
    }
    return {
      question_text: q.question_text.trim(),
      question_type: q.question_type,
      difficulty: q.difficulty,
    };
  });
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// POST /api/interview/start { resumeId, targetRole }
export const startInterview = async (req, res) => {
  try {
    const userId = await resolveUserId(req);
    if (!userId) return res.status(404).json({ error: "User not found" });

    const { resumeId, targetRole } = req.body || {};
    if (!resumeId || !UUID_RE.test(String(resumeId)) || !targetRole || typeof targetRole !== "string" || !targetRole.trim()) {
      return res.status(400).json({ error: "Valid resumeId and targetRole are required" });
    }

    const { data: resumeRow, error: resumeErr } = await supabase
      .from("resumes")
      .select("id, user_id, analysis_json")
      .eq("id", resumeId)
      .maybeSingle();

    if (resumeErr) {
      console.error("Fetch resume for interview error:", resumeErr);
      return res.status(500).json({ error: "Failed to load resume" });
    }
    if (!resumeRow) {
      return res.status(404).json({ error: "Resume not found" });
    }
    if (resumeRow.user_id !== userId) {
      return res.status(403).json({ error: "Forbidden: you do not own this resume" });
    }
    if (!resumeRow.analysis_json) {
      return res.status(400).json({ error: "Resume has not been analyzed yet. Please analyze it first." });
    }

    const analysis = resumeRow.analysis_json || {};
    const resumeSkills = Array.isArray(analysis.skills) ? analysis.skills : [];
    const resumeSkillSet = new Set(resumeSkills.map((s) => String(s).trim().toLowerCase()));

    const { data: matchingOpps } = await supabase
      .from("opportunities")
      .select("skills")
      .eq("status", "Active")
      .ilike("title", `%${targetRole.trim().replace(/[-_]/g, " ")}%`);

    const missingSkills = [];
    const seenMissing = new Set();
    for (const opp of matchingOpps ?? []) {
      const list = Array.isArray(opp.skills) ? opp.skills : [];
      for (const s of list) {
        if (typeof s !== "string" || !s.trim()) continue;
        const key = s.trim().toLowerCase();
        if (!resumeSkillSet.has(key) && !seenMissing.has(key)) {
          seenMissing.add(key);
          missingSkills.push(s.trim());
        }
      }
    }

    const contextText = JSON.stringify({
      targetRole: targetRole.trim(),
      resumeSkills,
      experience: analysis.experience || [],
      projects: analysis.projects || [],
      skillGaps: missingSkills.slice(0, 10),
    });

    let questions = null;
    let lastErr = null;
    for (let attempt = 0; attempt < 2; attempt++) {
      const prompt =
        attempt === 0
          ? `Candidate context:\n${contextText}`
          : `Return JSON only. No markdown fences or extra text.\n\nCandidate context:\n${contextText}`;
      try {
        const raw = await generateAIText(INTERVIEW_SYSTEM_PROMPT, prompt);
        questions = validateQuestionsSchema(extractJsonObject(raw));
        break;
      } catch (err) {
        lastErr = err;
      }
    }

    if (!questions) {
      console.error("Interview question generation failed:", lastErr);
      return res.status(502).json({
        error: "AI failed to generate valid interview questions. Please try again.",
      });
    }

    const { data: session, error: sessionErr } = await supabase
      .from("interview_sessions")
      .insert({
        user_id: userId,
        resume_id: resumeId,
        target_role: targetRole.trim(),
        status: "in_progress",
      })
      .select()
      .single();

    if (sessionErr) {
      console.error("Create interview session error:", sessionErr);
      return res.status(500).json({ error: "Failed to create interview session" });
    }

    const rowsToInsert = questions.map((q) => ({
      session_id: session.id,
      question_text: q.question_text,
      question_type: q.question_type,
      difficulty: q.difficulty,
      answer_text: null,
    }));

    const { data: insertedQuestions, error: qErr } = await supabase
      .from("interview_answers")
      .insert(rowsToInsert)
      .select()
      .order("created_at", { ascending: true });

    if (qErr) {
      console.error("Insert interview questions error:", qErr);
      return res.status(500).json({ error: "Failed to save interview questions" });
    }

    return res.status(201).json({ session, questions: insertedQuestions });
  } catch (error) {
    console.error("Start interview error:", error);
    return res.status(500).json({ error: "Internal server error" });
  }
};

// GET /api/interview/active
export const getActiveInterview = async (req, res) => {
  try {
    const userId = await resolveUserId(req);
    if (!userId) return res.status(404).json({ error: "User not found" });

    const { data: session } = await supabase
      .from("interview_sessions")
      .select("*")
      .eq("user_id", userId)
      .eq("status", "in_progress")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!session) {
      return res.status(200).json({ session: null, questions: [] });
    }

    const { data: questions } = await supabase
      .from("interview_answers")
      .select("*")
      .eq("session_id", session.id)
      .order("created_at", { ascending: true });

    return res.status(200).json({ session, questions: questions ?? [] });
  } catch (error) {
    console.error("Get active interview error:", error);
    return res.status(500).json({ error: "Internal server error" });
  }
};

// POST /api/interview/:sessionId/answer { questionId, answerText }
export const submitInterviewAnswer = async (req, res) => {
  try {
    const userId = await resolveUserId(req);
    if (!userId) return res.status(404).json({ error: "User not found" });

    const { sessionId } = req.params;
    const { questionId, answerText } = req.body || {};

    if (!UUID_RE.test(String(sessionId))) {
      return res.status(400).json({ error: "Invalid sessionId" });
    }
    if (typeof answerText !== "string" || !answerText.trim()) {
      return res.status(400).json({ error: "answerText cannot be empty" });
    }
    if (answerText.length > 5000) {
      return res.status(400).json({ error: "answerText cannot exceed 5000 characters" });
    }
    if (!questionId || !UUID_RE.test(String(questionId))) {
      return res.status(400).json({ error: "Valid questionId is required" });
    }

    const { data: session } = await supabase
      .from("interview_sessions")
      .select("id, user_id, status")
      .eq("id", sessionId)
      .maybeSingle();

    if (!session) {
      return res.status(404).json({ error: "Interview session not found" });
    }
    if (session.user_id !== userId) {
      return res.status(403).json({ error: "Forbidden: you do not own this interview session" });
    }
    if (session.status === "completed") {
      return res.status(400).json({ error: "Cannot submit answers to a completed interview session" });
    }

    const { data: updated, error: updateErr } = await supabase
      .from("interview_answers")
      .update({ answer_text: answerText.trim() })
      .eq("id", questionId)
      .eq("session_id", sessionId)
      .select()
      .maybeSingle();

    if (updateErr) {
      console.error("Save interview answer error:", updateErr);
      return res.status(500).json({ error: "Failed to save answer" });
    }
    if (!updated) {
      return res.status(404).json({ error: "Question not found in session" });
    }

    return res.status(200).json({ answer: updated });
  } catch (error) {
    console.error("Submit interview answer error:", error);
    return res.status(500).json({ error: "Internal server error" });
  }
};

// POST /api/interview/:sessionId/finish
export const finishInterview = async (req, res) => {
  try {
    const userId = await resolveUserId(req);
    if (!userId) return res.status(404).json({ error: "User not found" });

    const { sessionId } = req.params;
    const { data: session, error } = await supabase
      .from("interview_sessions")
      .update({ status: "completed", completed_at: new Date().toISOString() })
      .eq("id", sessionId)
      .eq("user_id", userId)
      .select()
      .maybeSingle();

    if (error) {
      console.error("Finish interview error:", error);
      return res.status(500).json({ error: "Failed to finish interview" });
    }
    if (!session) {
      return res.status(404).json({ error: "Interview session not found" });
    }

    return res.status(200).json({ session });
  } catch (error) {
    console.error("Finish interview error:", error);
    return res.status(500).json({ error: "Internal server error" });
  }
};

// GET /api/interview/:sessionId
export const getInterviewSession = async (req, res) => {
  try {
    const userId = await resolveUserId(req);
    if (!userId) return res.status(404).json({ error: "User not found" });

    const { sessionId } = req.params;
    if (!UUID_RE.test(String(sessionId))) {
      return res.status(400).json({ error: "Invalid sessionId" });
    }
    const { data: session, error: sessionErr } = await supabase
      .from("interview_sessions")
      .select("*")
      .eq("id", sessionId)
      .maybeSingle();

    if (sessionErr) {
      console.error("Get interview session error:", sessionErr);
      return res.status(500).json({ error: "Failed to load interview session" });
    }
    if (!session) {
      return res.status(404).json({ error: "Interview session not found" });
    }
    if (session.user_id !== userId) {
      return res.status(403).json({ error: "Forbidden: you do not own this interview session" });
    }

    const { data: questions, error: qErr } = await supabase
      .from("interview_answers")
      .select("*")
      .eq("session_id", sessionId)
      .order("created_at", { ascending: true });

    if (qErr) {
      console.error("Get interview questions error:", qErr);
      return res.status(500).json({ error: "Failed to load interview questions" });
    }

    return res.status(200).json({ session, questions: questions ?? [] });
  } catch (error) {
    console.error("Get interview session error:", error);
    return res.status(500).json({ error: "Internal server error" });
  }
};

const SCORE_SYSTEM_PROMPT = `You are an expert technical & HR interview evaluator.
Evaluate the candidate's answer to the interview question and return ONLY a valid JSON object matching this exact schema:
{
  "scores": {
    "clarity": 0,
    "correctness": 0,
    "structure": 0,
    "depth": 0
  },
  "overall": 0,
  "model_answer": "string",
  "tips": ["string"]
}

Rules:
- All scores (clarity, correctness, structure, depth, overall) must be numbers from 0 to 10.
- model_answer must be a concise, strong example answer.
- tips must be an array of 1-3 actionable improvement tips.`;

function validateScoreSchema(data) {
  if (!data || typeof data !== "object") throw new Error("Invalid score object");
  const isTen = (v) => typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= 10;
  if (!data.scores || typeof data.scores !== "object") throw new Error("Missing scores");
  for (const k of ["clarity", "correctness", "structure", "depth"]) {
    if (!isTen(data.scores[k])) throw new Error(`Invalid scores.${k}`);
  }
  if (!isTen(data.overall)) throw new Error("Invalid overall score");
  if (typeof data.model_answer !== "string" || !data.model_answer.trim()) {
    throw new Error("Missing model_answer");
  }
  if (!Array.isArray(data.tips)) throw new Error("Missing tips array");
  return data;
}

// POST /api/interview/:sessionId/score
export const scoreInterview = async (req, res) => {
  try {
    const userId = await resolveUserId(req);
    if (!userId) return res.status(404).json({ error: "User not found" });

    const { sessionId } = req.params;
    const { data: session, error: sessionErr } = await supabase
      .from("interview_sessions")
      .select("id, user_id, target_role")
      .eq("id", sessionId)
      .maybeSingle();

    if (sessionErr) {
      console.error("Score interview session fetch error:", sessionErr);
      return res.status(500).json({ error: "Failed to load interview session" });
    }
    if (!session) return res.status(404).json({ error: "Interview session not found" });
    if (session.user_id !== userId) {
      return res.status(403).json({ error: "Forbidden: you do not own this interview session" });
    }

    const { data: answers, error: ansErr } = await supabase
      .from("interview_answers")
      .select("*")
      .eq("session_id", sessionId)
      .order("created_at", { ascending: true });

    if (ansErr) {
      console.error("Fetch answers for scoring error:", ansErr);
      return res.status(500).json({ error: "Failed to load interview answers" });
    }

    const nonBlank = (answers ?? []).filter((a) => a.answer_text && a.answer_text.trim());
    if (nonBlank.length === 0) {
      return res.status(400).json({ error: "No answered questions to score." });
    }

    const scoredAnswers = [];
    for (const item of answers ?? []) {
      if (!item.answer_text || !item.answer_text.trim()) {
        scoredAnswers.push(item);
        continue;
      }
      if (item.score !== null && item.feedback_json) {
        scoredAnswers.push(item);
        continue;
      }

      let feedback = null;
      let lastErr = null;
      for (let attempt = 0; attempt < 2; attempt++) {
        const prompt =
          attempt === 0
            ? `Role: ${session.target_role}\nQuestion (${item.question_type}, ${item.difficulty}): ${item.question_text}\nCandidate Answer: ${item.answer_text}`
            : `Return JSON only. No markdown fences or extra text.\n\nRole: ${session.target_role}\nQuestion: ${item.question_text}\nCandidate Answer: ${item.answer_text}`;
        try {
          const raw = await generateAIText(SCORE_SYSTEM_PROMPT, prompt);
          feedback = validateScoreSchema(extractJsonObject(raw));
          break;
        } catch (err) {
          lastErr = err;
        }
      }

      if (!feedback) {
        if (lastErr?.status === 429) {
          return res.status(429).json({
            error: "AI service is currently busy (rate limit). Please try again in a moment.",
          });
        }
        return res.status(502).json({
          error: "AI failed to return valid scoring JSON. Please try again.",
        });
      }

      const roundedScore = Math.round(feedback.overall);
      const { data: updated } = await supabase
        .from("interview_answers")
        .update({ score: roundedScore, feedback_json: feedback })
        .eq("id", item.id)
        .select()
        .single();

      scoredAnswers.push(updated || { ...item, score: roundedScore, feedback_json: feedback });
    }

    return res.status(200).json({ sessionId, answers: scoredAnswers });
  } catch (error) {
    console.error("Score interview error:", error);
    return res.status(500).json({ error: "Internal server error" });
  }
};

// GET /api/interview/history
export const getInterviewHistory = async (req, res) => {
  try {
    const userId = await resolveUserId(req);
    if (!userId) return res.status(404).json({ error: "User not found" });

    const { data: sessions, error: sErr } = await supabase
      .from("interview_sessions")
      .select("id, target_role, status, created_at, completed_at")
      .eq("user_id", userId)
      .order("created_at", { ascending: false });

    if (sErr) {
      console.error("Fetch interview history error:", sErr);
      return res.status(500).json({ error: "Failed to load interview history" });
    }

    const sessionIds = (sessions ?? []).map((s) => s.id);
    const scoresBySession = new Map();

    if (sessionIds.length > 0) {
      const { data: ansRows } = await supabase
        .from("interview_answers")
        .select("session_id, score")
        .in("session_id", sessionIds)
        .not("score", "is", null);

      for (const row of ansRows ?? []) {
        const list = scoresBySession.get(row.session_id) ?? [];
        list.push(row.score);
        scoresBySession.set(row.session_id, list);
      }
    }

    const history = (sessions ?? []).map((s) => {
      const list = scoresBySession.get(s.id) ?? [];
      const avgScore =
        list.length > 0
          ? Math.round((list.reduce((a, b) => a + b, 0) / list.length) * 10) / 10
          : null;
      return {
        ...s,
        avgScore,
        answeredCount: list.length,
      };
    });

    return res.status(200).json({ sessions: history });
  } catch (error) {
    console.error("Get interview history error:", error);
    return res.status(500).json({ error: "Internal server error" });
  }
};
