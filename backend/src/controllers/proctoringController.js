import { supabase } from "../config/supabase.js";

const GRACE_SECONDS = Math.max(0, Number(process.env.PROCTORING_GRACE_SECONDS) || 15);
const MAX_VIOLATIONS = Math.max(1, Number(process.env.PROCTORING_MAX_VIOLATIONS) || 5);
const VIOLATION_POLICY = process.env.PROCTORING_VIOLATION_POLICY === "auto_submit" ? "auto_submit" : "flag";
const EVENT_DEBOUNCE_MS = 3000;
const ALLOWED_EVENT_TYPES = new Set([
  "no_face",
  "multiple_faces",
  "tab_switch",
  "fullscreen_exit",
  "camera_denied",
]);

/**
 * Start (or resume) a proctored assessment session with a server-enforced timer.
 */
export const startProctoringSession = async (req, res) => {
  try {
    const userId = req.user.id;
    const { testId, durationSeconds = 1800 } = req.body;

    if (!testId) {
      return res.status(400).json({ error: "testId is required" });
    }

    // Resume existing active session if present so page refresh cannot reset the timer
    const { data: existing } = await supabase
      .from("proctoring_sessions")
      .select("*")
      .eq("user_id", userId)
      .eq("test_id", String(testId))
      .eq("status", "active")
      .order("started_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (existing) {
      return res.json({ session: existing, resumed: true });
    }

    const safeDuration = Math.max(60, Math.min(Number(durationSeconds) || 1800, 10800));
    const startedAt = new Date();
    const expiresAt = new Date(startedAt.getTime() + safeDuration * 1000);

    const { data, error } = await supabase
      .from("proctoring_sessions")
      .insert({
        user_id: userId,
        test_id: String(testId),
        status: "active",
        duration_seconds: safeDuration,
        started_at: startedAt.toISOString(),
        expires_at: expiresAt.toISOString(),
      })
      .select()
      .single();

    if (error) {
      return res.status(500).json({ error: error.message });
    }

    return res.status(201).json({ session: data, resumed: false });
  } catch (err) {
    return res.status(500).json({ error: "Failed to start proctoring session" });
  }
};

/**
 * Get the active proctoring session for a test (used on page refresh).
 */
export const getActiveProctoringSession = async (req, res) => {
  try {
    const userId = req.user.id;
    const { testId } = req.query;
    if (!testId) {
      return res.status(400).json({ error: "testId is required" });
    }

    const { data, error } = await supabase
      .from("proctoring_sessions")
      .select("*")
      .eq("user_id", userId)
      .eq("test_id", String(testId))
      .eq("status", "active")
      .order("started_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) {
      return res.status(500).json({ error: error.message });
    }

    return res.json({ session: data || null });
  } catch (err) {
    return res.status(500).json({ error: "Failed to fetch active session" });
  }
};

/**
 * Log a proctoring violation (camera, gaze, tab switch, fullscreen exit).
 */
export const logProctoringViolation = async (req, res) => {
  try {
    const userId = req.user.id;
    const { sessionId, reason, details = {} } = req.body;

    if (!sessionId || !reason) {
      return res.status(400).json({ error: "sessionId and reason are required" });
    }

    const { data: session, error: sessionError } = await supabase
      .from("proctoring_sessions")
      .select("id, user_id, violation_count, status")
      .eq("id", sessionId)
      .eq("user_id", userId)
      .single();

    if (sessionError || !session) {
      return res.status(404).json({ error: "Proctoring session not found" });
    }

    const { error: insertError } = await supabase.from("proctoring_violations").insert({
      session_id: sessionId,
      user_id: userId,
      reason: String(reason),
      details,
    });

    if (insertError) {
      return res.status(500).json({ error: insertError.message });
    }

    const nextCount = (session.violation_count || 0) + 1;
    await supabase
      .from("proctoring_sessions")
      .update({ violation_count: nextCount })
      .eq("id", sessionId);

    return res.status(201).json({ violationCount: nextCount });
  } catch (err) {
    return res.status(500).json({ error: "Failed to log proctoring violation" });
  }
};

/**
 * Finish a proctoring session, enforcing server-side deadline + grace period.
 */
export const finishProctoringSession = async (req, res) => {
  try {
    const userId = req.user.id;
    const { sessionId, status = "completed" } = req.body;

    if (!sessionId) {
      return res.status(400).json({ error: "sessionId is required" });
    }

    const { data: session, error: fetchError } = await supabase
      .from("proctoring_sessions")
      .select("*")
      .eq("id", sessionId)
      .eq("user_id", userId)
      .single();

    if (fetchError || !session) {
      return res.status(404).json({ error: "Proctoring session not found" });
    }

    const nowMs = Date.now();
    const expiresMs = new Date(session.expires_at).getTime();
    const deadlineWithGraceMs = expiresMs + GRACE_SECONDS * 1000;
    const elapsedSeconds = Math.max(
      0,
      Math.round((nowMs - new Date(session.started_at).getTime()) / 1000)
    );

    if (nowMs > deadlineWithGraceMs) {
      await supabase
        .from("proctoring_sessions")
        .update({ status: "expired", finished_at: new Date(nowMs).toISOString() })
        .eq("id", sessionId);

      return res.status(400).json({
        error: "Assessment deadline exceeded. Late submission rejected.",
        expired: true,
        elapsedSeconds,
      });
    }

    const allowedStatus = ["completed", "expired", "terminated"].includes(status)
      ? status
      : "completed";

    const { data, error } = await supabase
      .from("proctoring_sessions")
      .update({
        status: allowedStatus,
        finished_at: new Date(nowMs).toISOString(),
      })
      .eq("id", sessionId)
      .eq("user_id", userId)
      .select()
      .single();

    if (error || !data) {
      return res.status(500).json({ error: "Failed to finalize session" });
    }

    return res.json({ session: data, elapsedSeconds });
  } catch (err) {
    return res.status(500).json({ error: "Failed to finish proctoring session" });
  }
};

/**
 * Log a proctoring event (no_face, multiple_faces, tab_switch, fullscreen_exit, camera_denied)
 * with attempt ownership validation, server-side debouncing, and threshold enforcement.
 */
export const logProctoringEvent = async (req, res) => {
  try {
    const userId = req.user.id;
    const { attemptId, type, metadata = {} } = req.body;

    if (!attemptId || !type || !ALLOWED_EVENT_TYPES.has(type)) {
      return res.status(400).json({ error: "Valid attemptId and event type are required" });
    }

    const { data: session, error: sessionError } = await supabase
      .from("proctoring_sessions")
      .select("id, user_id, violation_count, flagged, status")
      .eq("id", attemptId)
      .eq("user_id", userId)
      .single();

    if (sessionError || !session) {
      return res.status(404).json({ error: "Assessment attempt not found" });
    }

    // Server-side debounce: ignore duplicate event type within EVENT_DEBOUNCE_MS
    const debounceCutoff = new Date(Date.now() - EVENT_DEBOUNCE_MS).toISOString();
    const { data: recentEvent } = await supabase
      .from("proctoring_events")
      .select("id")
      .eq("attempt_id", attemptId)
      .eq("type", type)
      .gte("timestamp", debounceCutoff)
      .limit(1)
      .maybeSingle();

    if (recentEvent) {
      return res.status(200).json({
        debounced: true,
        violationCount: session.violation_count || 0,
        flagged: Boolean(session.flagged),
        autoSubmit: false,
      });
    }

    const { error: insertError } = await supabase.from("proctoring_events").insert({
      attempt_id: attemptId,
      user_id: userId,
      type,
      metadata,
    });

    if (insertError) {
      return res.status(500).json({ error: insertError.message });
    }

    const nextCount = (session.violation_count || 0) + 1;
    const thresholdReached = nextCount >= MAX_VIOLATIONS;
    const shouldAutoSubmit = thresholdReached && VIOLATION_POLICY === "auto_submit";

    await supabase
      .from("proctoring_sessions")
      .update({
        violation_count: nextCount,
        flagged: Boolean(session.flagged) || thresholdReached,
        ...(shouldAutoSubmit ? { status: "terminated", finished_at: new Date().toISOString() } : {}),
      })
      .eq("id", attemptId);

    return res.status(201).json({
      debounced: false,
      violationCount: nextCount,
      flagged: Boolean(session.flagged) || thresholdReached,
      autoSubmit: shouldAutoSubmit,
      maxViolations: MAX_VIOLATIONS,
    });
  } catch (err) {
    return res.status(500).json({ error: "Failed to log proctoring event" });
  }
};

/**
 * Get proctoring summary (violation count + integrity status) for a test attempt.
 */
export const getProctoringSummary = async (req, res) => {
  try {
    const { testId } = req.params;
    const isPrivileged = ["admin", "industry"].includes(req.user.role);
    const targetUserId = isPrivileged && req.query.userId ? req.query.userId : req.user.id;

    const { data: session, error } = await supabase
      .from("proctoring_sessions")
      .select("id, test_id, status, violation_count, flagged, started_at, finished_at")
      .eq("user_id", targetUserId)
      .eq("test_id", String(testId))
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) {
      return res.status(500).json({ error: error.message });
    }

    if (!session) {
      return res.json({ summary: null });
    }

    const { count: eventCount } = await supabase
      .from("proctoring_events")
      .select("id", { count: "exact", head: true })
      .eq("attempt_id", session.id);

    const violations = eventCount ?? session.violation_count ?? 0;
    let integrityStatus = "Clean";
    if (session.flagged || session.status === "terminated") {
      integrityStatus = "Flagged";
    } else if (violations > 0) {
      integrityStatus = "Warnings";
    }

    return res.json({
      summary: {
        sessionId: session.id,
        testId: session.test_id,
        status: session.status,
        violationCount: violations,
        flagged: Boolean(session.flagged),
        integrityStatus,
      },
    });
  } catch (err) {
    return res.status(500).json({ error: "Failed to fetch proctoring summary" });
  }
};
