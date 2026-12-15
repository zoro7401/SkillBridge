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
  const dbg = process.env.DEBUG_TIMING === "1";
  const tTotal = performance.now();
  try {
    const tDbRead = performance.now();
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
    const cleanRole = targetRole.trim();

    // Reuse existing in-progress session for same user + resume + targetRole if it already has questions
    const [{ data: existingSession }, { data: matchingOpps }] = await Promise.all([
      supabase
        .from("interview_sessions")
        .select("id, user_id, resume_id, target_role, status, created_at")
        .eq("user_id", userId)
        .eq("resume_id", resumeId)
        .eq("target_role", cleanRole)
        .eq("status", "in_progress")
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
      supabase
        .from("opportunities")
        .select("skills")
        .eq("status", "Active")
        .ilike("title", `%${cleanRole.replace(/[-_]/g, " ")}%`),
    ]);

    if (existingSession) {
      const { data: existingQuestions } = await supabase
        .from("interview_answers")
        .select("*")
        .eq("session_id", existingSession.id)
        .order("created_at", { ascending: true });
      if (existingQuestions && existingQuestions.length > 0) {
        if (dbg) {
          console.log(`[TIMING][startInterview] reusedSession=true dbReads=${Math.round(performance.now() - tDbRead)}ms total=${Math.round(performance.now() - tTotal)}ms`);
        }
        return res.status(200).json({ session: existingSession, questions: existingQuestions });
      }
    }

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

    // Compact summary instead of full analysis_json
    const compactExperience = (Array.isArray(analysis.experience) ? analysis.experience : [])
      .slice(0, 2)
      .map((e) => `${e.role || ""} at ${e.company || ""}`.trim());
    const compactProjects = (Array.isArray(analysis.projects) ? analysis.projects : [])
      .slice(0, 2)
      .map((p) => `${p.name || ""} (${(p.technologies || []).slice(0, 4).join(", ")})`.trim());

    const contextText = JSON.stringify({
      targetRole: cleanRole,
      skills: resumeSkills.slice(0, 15),
      experience: compactExperience,
      projects: compactProjects,
      skillGaps: missingSkills.slice(0, 8),
    });

    const dbReadMs = Math.round(performance.now() - tDbRead);
    let questions = null;
    let lastErr = null;
    let llmMs = 0;
    for (let attempt = 0; attempt < 2; attempt++) {
      const prompt =
        attempt === 0
          ? `Candidate context:\n${contextText}`
          : `Return JSON only. No markdown fences or extra text.\n\nCandidate context:\n${contextText}`;
      try {
        const tLlm = performance.now();
        const raw = await generateAIText(INTERVIEW_SYSTEM_PROMPT, prompt, {
          maxTokens: 1500,
          jsonMode: true,
          fast: true,
        });
        llmMs += Math.round(performance.now() - tLlm);
        questions = validateQuestionsSchema(extractJsonObject(raw));
        break;
      } catch (err) {
        lastErr = err;
        if (err?.status === 429) break;
      }
    }

    if (!questions) {
      console.error("Interview question generation failed:", lastErr);
      return res.status(502).json({
        error: "AI failed to generate valid interview questions. Please try again.",
      });
    }

    const tInsert = performance.now();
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

    if (dbg) {
      console.log(`[TIMING][startInterview] dbReads=${dbReadMs}ms llm=${llmMs}ms inserts=${Math.round(performance.now() - tInsert)}ms total=${Math.round(performance.now() - tTotal)}ms`);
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
      .select("id, user_id, status, target_role")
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
      .update({ answer_text: answerText.trim(), score: null, feedback_json: null })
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

    // Background non-blocking pre-score so Finish & Score is near-instant
    scoreSingleAnswer(updated, session.target_role)
      .then(async (feedback) => {
        if (!feedback) return;
        await supabase
          .from("interview_answers")
          .update({ score: Math.round(feedback.overall), feedback_json: feedback })
          .eq("id", updated.id)
          .is("score", null);
      })
      .catch(() => {});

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
    const tInsert = performance.now();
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
- model_answer must be a brief 1-2 sentence example answer.
- tips must be an array of 1-2 short actionable tips.`;

const BATCH_SCORE_SYSTEM_PROMPT = `You are an expert technical & HR interview evaluator.
Evaluate all candidate answers below and return ONLY a valid JSON object matching this exact schema:
{
  "results": [
    {
      "id": "string (exact question id from input)",
      "scores": { "clarity": 0, "correctness": 0, "structure": 0, "depth": 0 },
      "overall": 0,
      "model_answer": "string (brief 1-2 sentence example answer)",
      "tips": ["string (1-2 short tips)"]
    }
  ]
}
All scores must be numbers 0-10. Return one entry per input item with its exact id.`;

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

async function scoreSingleAnswer(item, targetRole) {
  let lastErr = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    const prompt =
      attempt === 0
        ? `Role: ${targetRole}\nQuestion (${item.question_type}, ${item.difficulty}): ${item.question_text}\nCandidate Answer: ${item.answer_text}`
        : `Return JSON only. No markdown fences or extra text.\n\nRole: ${targetRole}\nQuestion: ${item.question_text}\nCandidate Answer: ${item.answer_text}`;
    try {
      const raw = await generateAIText(SCORE_SYSTEM_PROMPT, prompt, {
        maxTokens: 400,
        jsonMode: true,
        fast: true,
      });
      return validateScoreSchema(extractJsonObject(raw));
    } catch (err) {
      lastErr = err;
      if (err?.status === 429) break;
    }
  }
  throw lastErr || new Error("Failed to score answer");
}

// POST /api/interview/:sessionId/score
export const scoreInterview = async (req, res) => {
  const dbg = process.env.DEBUG_TIMING === "1";
  const tTotal = performance.now();
  try {
    const tDbRead = performance.now();
    const userId = await resolveUserId(req);
    if (!userId) return res.status(404).json({ error: "User not found" });

    const { sessionId } = req.params;
    const [{ data: session, error: sessionErr }, { data: answers, error: ansErr }] = await Promise.all([
      supabase
        .from("interview_sessions")
        .select("id, user_id, target_role")
        .eq("id", sessionId)
        .maybeSingle(),
      supabase
        .from("interview_answers")
        .select("*")
        .eq("session_id", sessionId)
        .order("created_at", { ascending: true }),
    ]);

    if (sessionErr) {
      console.error("Score interview session fetch error:", sessionErr);
      return res.status(500).json({ error: "Failed to load interview session" });
    }
    if (!session) return res.status(404).json({ error: "Interview session not found" });
    if (session.user_id !== userId) {
      return res.status(403).json({ error: "Forbidden: you do not own this interview session" });
    }
    if (ansErr) {
      console.error("Fetch answers for scoring error:", ansErr);
      return res.status(500).json({ error: "Failed to load interview answers" });
    }

    const nonBlank = (answers ?? []).filter((a) => a.answer_text && a.answer_text.trim());
    if (nonBlank.length === 0) {
      return res.status(400).json({ error: "No answered questions to score." });
    }

    const toScore = nonBlank.filter((a) => a.score === null || !a.feedback_json);
    const dbReadMs = Math.round(performance.now() - tDbRead);
    let llmTotalMs = 0;
    let dbWriteTotalMs = 0;
    const feedbackById = new Map();

    if (toScore.length > 0) {
      const tLlm = performance.now();
      let batchSucceeded = false;
      if (toScore.length > 1) {
        try {
          const batchPayload = toScore.map((item) => ({
            id: item.id,
            type: item.question_type,
            difficulty: item.difficulty,
            question: item.question_text,
            answer: item.answer_text.slice(0, 1200),
          }));
          const raw = await generateAIText(
            BATCH_SCORE_SYSTEM_PROMPT,
            `Role: ${session.target_role}\nItems:\n${JSON.stringify(batchPayload)}`,
            { maxTokens: Math.min(2400, 260 * toScore.length), jsonMode: true, fast: true }
          );
          const parsed = extractJsonObject(raw);
          const results = Array.isArray(parsed?.results) ? parsed.results : [];
          for (const r of results) {
            if (r?.id && toScore.some((t) => t.id === r.id)) {
              const valid = validateScoreSchema(r);
              feedbackById.set(r.id, {
                scores: valid.scores,
                overall: valid.overall,
                model_answer: valid.model_answer,
                tips: valid.tips,
              });
            }
          }
          if (feedbackById.size === toScore.length) {
            batchSucceeded = true;
          }
        } catch (err) {
          if (err?.status === 429) {
            return res.status(429).json({
              error: "AI service is currently busy (rate limit). Please try again in a moment.",
            });
          }
        }
      }

      // Fallback: parallel scoring capped at 4 concurrent calls for any missing items
      if (!batchSucceeded) {
        const remaining = toScore.filter((item) => !feedbackById.has(item.id));
        const CONCURRENCY = 4;
        for (let i = 0; i < remaining.length; i += CONCURRENCY) {
          const chunk = remaining.slice(i, i + CONCURRENCY);
          try {
            const chunkResults = await Promise.all(
              chunk.map(async (item) => ({
                id: item.id,
                feedback: await scoreSingleAnswer(item, session.target_role),
              }))
            );
            for (const { id, feedback } of chunkResults) {
              feedbackById.set(id, feedback);
            }
          } catch (err) {
            if (err?.status === 429) {
              return res.status(429).json({
                error: "AI service is currently busy (rate limit). Please try again in a moment.",
              });
            }
            return res.status(502).json({
              error: "AI failed to return valid scoring JSON. Please try again.",
            });
          }
        }
      }
      llmTotalMs = Math.round(performance.now() - tLlm);
    }

    const tDbWrite = performance.now();
    const updateEntries = Array.from(feedbackById.entries());
    const updatedMap = new Map();
    if (updateEntries.length > 0) {
      const updatedRows = await Promise.all(
        updateEntries.map(async ([id, feedback]) => {
          const roundedScore = Math.round(feedback.overall);
          const { data: updated } = await supabase
            .from("interview_answers")
            .update({ score: roundedScore, feedback_json: feedback })
            .eq("id", id)
            .select()
            .single();
          return { id, updated, roundedScore, feedback };
        })
      );
      for (const row of updatedRows) {
        updatedMap.set(row.id, row.updated || { score: row.roundedScore, feedback_json: row.feedback });
      }
    }
    dbWriteTotalMs = Math.round(performance.now() - tDbWrite);

    const scoredAnswers = (answers ?? []).map((item) => {
      const up = updatedMap.get(item.id);
      return up ? { ...item, ...up } : item;
    });

    if (dbg) {
      console.log(`[TIMING][scoreInterview] dbRead=${dbReadMs}ms llmTotal=${llmTotalMs}ms dbWriteTotal=${dbWriteTotalMs}ms toScore=${toScore.length}/${nonBlank.length} total=${Math.round(performance.now() - tTotal)}ms`);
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
