import path from "path";
import crypto from "crypto";
import { createRequire } from "module";
import mammoth from "mammoth";
import { supabase } from "../config/supabase.js";
import { resolveUserId } from "../utils/resolveUserId.js";
import { generateAIText } from "../utils/aiProvider.js";

const MAX_RESUME_CHARS = 6000;
const TRENDING_CACHE_TTL_MS = 5 * 60 * 1000;
let trendingCache = { counts: null, expiresAt: 0 };
const analysisCache = new Map(); // sha256(cleanedText) -> analysis object

function cleanResumeText(text) {
  return String(text || "").replace(/\s+/g, " ").trim().slice(0, MAX_RESUME_CHARS);
}

function hashText(text) {
  return crypto.createHash("sha256").update(text).digest("hex");
}

const require = createRequire(import.meta.url);
const { PDFParse } = require("pdf-parse");

const ALLOWED_MIME_TYPES = new Set([
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
]);

const ALLOWED_EXTENSIONS = new Set([".pdf", ".docx"]);
const MIN_PARSED_TEXT_LENGTH = 50;

// POST /api/resume/upload
export const uploadResume = async (req, res) => {
  const dbg = process.env.DEBUG_TIMING === "1";
  const tTotal = performance.now();
  try {
    const userId = await resolveUserId(req);
    if (!userId) return res.status(404).json({ error: "User not found" });

    if (!req.file) {
      return res.status(400).json({ error: "No file provided" });
    }

    const ext = path.extname(req.file.originalname || "").toLowerCase();
    const mime = (req.file.mimetype || "").toLowerCase();

    if (!ALLOWED_MIME_TYPES.has(mime) || !ALLOWED_EXTENSIONS.has(ext)) {
      return res.status(400).json({
        error: "Invalid file type. Only PDF and DOCX files are allowed.",
      });
    }

    // Parse text before uploading so scanned/empty files are rejected early
    const tParse = performance.now();
    let parsedText = "";
    if (ext === ".pdf") {
      const parser = new PDFParse({ data: req.file.buffer });
      const pdfData = await parser.getText();
      parsedText = (pdfData.text || "").trim();
    } else if (ext === ".docx") {
      const docxResult = await mammoth.extractRawText({ buffer: req.file.buffer });
      parsedText = (docxResult.value || "").trim();
    }

    if (parsedText.length < MIN_PARSED_TEXT_LENGTH) {
      return res.status(400).json({
        error: "This looks like a scanned PDF. Upload a text-based PDF or DOCX.",
      });
    }
    const parseMs = Math.round(performance.now() - tParse);

    const safeName = req.file.originalname.replace(/[^a-zA-Z0-9._-]/g, "_");
    const storagePath = `${userId}/${Date.now()}-${safeName}`;

    const tUpload = performance.now();
    const { error: uploadError } = await supabase.storage
      .from("resumes")
      .upload(storagePath, req.file.buffer, {
        contentType: req.file.mimetype,
        upsert: false,
      });

    if (uploadError) {
      console.error("Upload resume file error:", uploadError);
      return res.status(500).json({ error: `Failed to upload file: ${uploadError.message}` });
    }

    const uploadMs = Math.round(performance.now() - tUpload);
    const { data: publicUrlData } = supabase.storage
      .from("resumes")
      .getPublicUrl(storagePath);

    const tDb = performance.now();
    const { data, error: insertError } = await supabase
      .from("resumes")
      .insert({
        user_id: userId,
        file_url: publicUrlData.publicUrl,
        parsed_text: parsedText,
      })
      .select("id")
      .single();

    if (insertError) {
      console.error("Insert resume row error:", insertError);
      return res.status(500).json({ error: "Failed to save resume record" });
    }

    const dbMs = Math.round(performance.now() - tDb);
    if (dbg) {
      console.log(`[TIMING][uploadResume] parse=${parseMs}ms upload=${uploadMs}ms dbInsert=${dbMs}ms total=${Math.round(performance.now() - tTotal)}ms`);
    }

    return res.status(201).json({
      resumeId: data.id,
      parsedText,
    });
  } catch (error) {
    console.error("Upload resume error:", error);
    return res.status(500).json({ error: "Internal server error" });
  }
};

const RESUME_ANALYSIS_SYSTEM_PROMPT = `You are an expert technical resume reviewer and ATS analyzer.
Analyze the provided resume text and return ONLY a valid JSON object matching this exact schema:
{
  "skills": ["string"],
  "education": [{ "degree": "string", "institution": "string", "year": "string" }],
  "experience": [{ "role": "string", "company": "string", "duration": "string", "highlights": ["string"] }],
  "projects": [{ "name": "string", "description": "string", "technologies": ["string"] }],
  "section_scores": {
    "format": { "score": 0, "reason": "string" },
    "keywords": { "score": 0, "reason": "string" },
    "impact": { "score": 0, "reason": "string" },
    "completeness": { "score": 0, "reason": "string" }
  },
  "overall_score": 0,
  "suggestions": ["string"]
}

Scoring rubric (0-100 for each):
- format: layout clarity, consistent headings, readability.
- keywords: relevant technical skills, tools, and role-specific terminology.
- impact: quantified achievements, metrics, action verbs, measurable outcomes.
- completeness: presence of contact info, education, experience/projects, and skills.
Every score MUST include a brief 1-sentence "reason" string. Keep "suggestions" to 2-3 concise, actionable tips and project descriptions to 1 sentence.`;

function extractJsonObject(raw) {
  const cleaned = raw
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) {
    throw new Error("No JSON object found in LLM response");
  }
  return JSON.parse(cleaned.slice(start, end + 1));
}

function validateAnalysisSchema(data) {
  if (!data || typeof data !== "object") throw new Error("Invalid analysis object");
  if (!Array.isArray(data.skills)) data.skills = [];
  if (!Array.isArray(data.education)) data.education = [];
  if (!Array.isArray(data.experience)) data.experience = [];
  if (!Array.isArray(data.projects)) data.projects = [];
  if (!Array.isArray(data.suggestions)) data.suggestions = [];

  const toScore = (v) => {
    const n = typeof v === "number" ? v : Number(v);
    if (!Number.isFinite(n)) return null;
    return Math.max(0, Math.min(100, Math.round(n)));
  };

  const overall = toScore(data.overall_score);
  if (overall === null) throw new Error("Invalid overall_score");
  data.overall_score = overall;

  const sections = ["format", "keywords", "impact", "completeness"];
  if (!data.section_scores || typeof data.section_scores !== "object") {
    throw new Error("Missing section_scores");
  }
  for (const key of sections) {
    const sec = data.section_scores[key];
    const s = sec ? toScore(sec.score) : null;
    if (s === null || typeof sec.reason !== "string" || !sec.reason.trim()) {
      throw new Error(`Invalid section_scores.${key}`);
    }
    sec.score = s;
  }
  return data;
}

async function autoPopulateSkillProfile(userId, extractedSkills) {
  const { data: existingRows } = await supabase
    .from("skill_profile")
    .select("skill_name, trust_level")
    .eq("user_id", userId);

  const existingSet = new Set(
    (existingRows ?? []).map((r) => String(r.skill_name || "").trim().toLowerCase())
  );

  const now = new Date().toISOString();
  const seenInResume = new Set();
  const toInsert = [];

  for (const rawSkill of extractedSkills) {
    if (typeof rawSkill !== "string") continue;
    const trimmed = rawSkill.trim();
    const key = trimmed.toLowerCase();
    if (!trimmed || seenInResume.has(key) || existingSet.has(key)) continue;
    seenInResume.add(key);
    toInsert.push({
      user_id: userId,
      skill_name: trimmed,
      current_score: 0,
      trust_level: "self-declared",
      proficiency_level: "Beginner",
      last_updated: now,
    });
  }

  if (toInsert.length > 0) {
    await Promise.allSettled(
      toInsert.map((row) =>
        supabase
          .from("skill_profile")
          .insert(row)
          .then(() => {})
          .catch(() => {
            // Ignore check-constraint rejections for non-canonical skill names
          })
      )
    );
  }
}

async function getTrendingSkillCounts() {
  const now = Date.now();
  if (trendingCache.counts && now < trendingCache.expiresAt) {
    return trendingCache.counts;
  }

  const { data } = await supabase
    .from("opportunities")
    .select("skills")
    .eq("status", "Active");

  const counts = new Map();
  for (const row of data ?? []) {
    const rawSkills = Array.isArray(row.skills)
      ? row.skills
      : typeof row.skills === "string"
        ? row.skills.split(",")
        : [];
    for (const item of rawSkills) {
      if (typeof item !== "string") continue;
      const normalized = item.trim().replace(/\s+/g, " ").toLowerCase();
      if (!normalized) continue;
      counts.set(normalized, (counts.get(normalized) ?? 0) + 1);
    }
  }
  trendingCache = { counts, expiresAt: now + TRENDING_CACHE_TTL_MS };
  return counts;
}

async function computeMissingTrendingSkills(resumeSkills) {
  const resumeSet = new Set(
    resumeSkills.map((s) => String(s || "").trim().toLowerCase()).filter(Boolean)
  );
  const allCounts = await getTrendingSkillCounts();
  const missing = [];
  for (const [skill, count] of allCounts.entries()) {
    if (!resumeSet.has(skill)) {
      missing.push([skill, count]);
    }
  }

  return missing
    .map(([skill, count]) => ({ skill, count }))
    .sort((a, b) => b.count - a.count || a.skill.localeCompare(b.skill))
    .slice(0, 10);
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// POST /api/resume/analyze
export const analyzeResume = async (req, res) => {
  const dbg = process.env.DEBUG_TIMING === "1";
  const tTotal = performance.now();
  try {
    const tDbRead = performance.now();
    const userId = await resolveUserId(req);
    if (!userId) return res.status(404).json({ error: "User not found" });

    const { resumeId } = req.body || {};
    if (!resumeId || !UUID_RE.test(String(resumeId))) {
      return res.status(400).json({ error: "Valid resumeId is required" });
    }

    const { data: resumeRow, error: fetchError } = await supabase
      .from("resumes")
      .select("id, user_id, parsed_text")
      .eq("id", resumeId)
      .maybeSingle();

    if (fetchError) {
      console.error("Fetch resume error:", fetchError);
      return res.status(500).json({ error: "Failed to load resume" });
    }
    if (!resumeRow) {
      return res.status(404).json({ error: "Resume not found" });
    }
    if (resumeRow.user_id !== userId) {
      return res.status(403).json({ error: "Forbidden: you do not own this resume" });
    }
    if (!resumeRow.parsed_text) {
      return res.status(400).json({ error: "Resume has no parsed text to analyze" });
    }
    const cleanedText = cleanResumeText(resumeRow.parsed_text);
    const textHash = hashText(cleanedText);
    const dbReadMs = Math.round(performance.now() - tDbRead);

    let analysis = analysisCache.get(textHash) || null;
    let lastParseError = null;
    let llmMs = 0;
    let valMs = 0;
    let retries = 0;
    let cacheHit = Boolean(analysis);

    if (!analysis) {
      for (let attempt = 0; attempt < 2; attempt++) {
        if (attempt > 0) retries++;
        const prompt =
          attempt === 0
            ? `Resume text:\n\n${cleanedText}`
            : `Return JSON only. Do not include markdown fences, comments, or extra text.\n\nResume text:\n\n${cleanedText}`;

        try {
          const tLlm = performance.now();
          const raw = await generateAIText(RESUME_ANALYSIS_SYSTEM_PROMPT, prompt, {
            maxTokens: 1200,
            jsonMode: true,
          });
          llmMs += Math.round(performance.now() - tLlm);
          const tVal = performance.now();
          analysis = validateAnalysisSchema(extractJsonObject(raw));
          valMs += Math.round(performance.now() - tVal);
          if (analysisCache.size >= 200) {
            const firstKey = analysisCache.keys().next().value;
            analysisCache.delete(firstKey);
          }
          analysisCache.set(textHash, analysis);
          break;
        } catch (err) {
          lastParseError = err;
          if (err?.status === 429) break;
        }
      }
    }

    if (!analysis) {
      if (lastParseError?.status === 429) {
        return res.status(429).json({
          error: "AI service is currently busy (rate limit). Please try again in a moment.",
        });
      }
      console.error("Resume analysis JSON validation failed:", lastParseError);
      return res.status(502).json({
        error: "AI analysis returned an invalid format. Please try again.",
      });
    }

    const tPost = performance.now();
    const [
      { error: updateError },
      ,
      { data: targetRoleRow },
      missingTrendingSkills,
    ] = await Promise.all([
      supabase
        .from("resumes")
        .update({
          score: Math.round(analysis.overall_score),
          analysis_json: analysis,
        })
        .eq("id", resumeId)
        .eq("user_id", userId),
      autoPopulateSkillProfile(userId, analysis.skills),
      supabase
        .from("student_target_role")
        .select("role_id")
        .eq("user_id", userId)
        .maybeSingle(),
      computeMissingTrendingSkills(analysis.skills),
    ]);

    if (updateError) {
      console.error("Update resume analysis error:", updateError);
      return res.status(500).json({ error: "Failed to save resume analysis" });
    }
    const postWriteMs = Math.round(performance.now() - tPost);

    const tGap = performance.now();
    let roleGap = null;
    if (targetRoleRow?.role_id) {
      const resumeSkillSet = new Set(
        analysis.skills.map((s) => String(s).trim().toLowerCase())
      );
      const { data: matchingOpps } = await supabase
        .from("opportunities")
        .select("skills")
        .eq("status", "Active")
        .ilike("title", `%${targetRoleRow.role_id.replace(/[-_]/g, " ")}%`);

      const requiredSet = new Set();
      for (const opp of matchingOpps ?? []) {
        const list = Array.isArray(opp.skills) ? opp.skills : [];
        for (const s of list) {
          if (typeof s === "string" && s.trim()) requiredSet.add(s.trim());
        }
      }
      const requiredSkills = Array.from(requiredSet);
      const matchedSkills = requiredSkills.filter((s) =>
        resumeSkillSet.has(s.toLowerCase())
      );
      const missingSkills = requiredSkills.filter(
        (s) => !resumeSkillSet.has(s.toLowerCase())
      );
      const matchPercentage =
        requiredSkills.length > 0
          ? Math.round((matchedSkills.length / requiredSkills.length) * 100)
          : null;

      roleGap = {
        targetRole: targetRoleRow.role_id,
        matchedSkills,
        missingSkills,
        matchPercentage,
      };
    }

    const gapMs = Math.round(performance.now() - tGap);
    if (dbg) {
      console.log(`[TIMING][analyzeResume] cacheHit=${cacheHit} dbRead=${dbReadMs}ms llm=${llmMs}ms val=${valMs}ms retries=${retries} postParallel=${postWriteMs}ms gap=${gapMs}ms total=${Math.round(performance.now() - tTotal)}ms`);
    }

    return res.status(200).json({
      resumeId,
      analysis,
      roleGap,
      missingTrendingSkills,
    });
  } catch (error) {
    console.error("Analyze resume error:", error);
    return res.status(500).json({ error: "Internal server error" });
  }
};

// GET /api/resume/list
export const listResumes = async (req, res) => {
  try {
    const userId = await resolveUserId(req);
    if (!userId) return res.status(404).json({ error: "User not found" });

    const { data, error } = await supabase
      .from("resumes")
      .select("id, file_url, score, created_at")
      .eq("user_id", userId)
      .order("created_at", { ascending: false });

    if (error) {
      console.error("List resumes error:", error);
      return res.status(500).json({ error: "Failed to load resumes" });
    }

    return res.status(200).json({ resumes: data ?? [] });
  } catch (error) {
    console.error("List resumes error:", error);
    return res.status(500).json({ error: "Internal server error" });
  }
};
