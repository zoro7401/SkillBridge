import { useEffect, useState, useRef } from "react";
import DashboardLayout from "../../components/layout/DashboardLayout";
import LoadingState from "../../components/common/LoadingState";
import ProgressBar from "../../components/common/ProgressBar";
import { Microphone, MicrophoneSlash, WarningCircle, ArrowLeft, ArrowRight } from "@phosphor-icons/react";

const API_BASE_URL =
  import.meta.env.VITE_API_URL || "http://localhost:5000/api";

const getAuthHeaders = () => {
  const token = localStorage.getItem("authToken");
  return token ? { Authorization: `Bearer ${token}` } : {};
};

const getSpeechRecognition = () =>
  typeof window !== "undefined"
    ? window.SpeechRecognition || window.webkitSpeechRecognition || null
    : null;

const formatRoleTitle = (role = "") =>
  String(role)
    .replace(/[-_]+/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .trim();

export default function InterviewPrep() {
  const [resumes, setResumes] = useState([]);
  const [selectedResumeId, setSelectedResumeId] = useState("");
  const [targetRole, setTargetRole] = useState("");

  const [session, setSession] = useState(null);
  const [questions, setQuestions] = useState([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answerDraft, setAnswerDraft] = useState("");

  const [history, setHistory] = useState([]);
  const [selectedHistorySession, setSelectedHistorySession] = useState(null);

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [listening, setListening] = useState(false);

  const recognitionRef = useRef(null);
  const speechSupported = Boolean(getSpeechRecognition());

  const loadHistory = async () => {
    const res = await fetch(`${API_BASE_URL}/interview/history`, {
      credentials: "include",
      headers: { ...getAuthHeaders() },
    });
    if (res.ok) {
      const data = await res.json();
      setHistory(data.sessions ?? []);
    }
  };

  useEffect(() => {
    let active = true;
    async function init() {
      try {
        const [activeRes, resumesRes] = await Promise.all([
          fetch(`${API_BASE_URL}/interview/active`, { credentials: "include", headers: { ...getAuthHeaders() } }),
          fetch(`${API_BASE_URL}/resume/list`, { credentials: "include", headers: { ...getAuthHeaders() } }),
        ]);

        if (resumesRes.ok) {
          const rData = await resumesRes.json();
          if (active) {
            const list = rData.resumes ?? [];
            setResumes(list);
            if (list.length > 0) setSelectedResumeId(list[0].id);
          }
        }

        if (activeRes.ok) {
          const aData = await activeRes.json();
          if (active && aData.session) {
            setSession(aData.session);
            const qs = aData.questions ?? [];
            setQuestions(qs);
            const firstUnanswered = qs.findIndex((q) => !q.answer_text);
            const idx = firstUnanswered >= 0 ? firstUnanswered : 0;
            setCurrentIndex(idx);
            setAnswerDraft(qs[idx]?.answer_text || "");
          }
        }

        // Prefetch history lazily without blocking initial render
        fetch(`${API_BASE_URL}/interview/history`, { credentials: "include", headers: { ...getAuthHeaders() } })
          .then((r) => (r.ok ? r.json() : null))
          .then((hData) => {
            if (active && hData) setHistory(hData.sessions ?? []);
          })
          .catch(() => {});
      } catch (err) {
        if (active) setError(err.message || "Failed to load interview prep");
      } finally {
        if (active) setLoading(false);
      }
    }
    init();
    return () => {
      active = false;
      recognitionRef.current?.stop?.();
    };
  }, []);

  const toggleVoiceInput = () => {
    const SpeechRec = getSpeechRecognition();
    if (!SpeechRec) return;

    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }

    const rec = new SpeechRec();
    rec.lang = "en-US";
    rec.interimResults = false;
    rec.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript || "";
      if (transcript) {
        setAnswerDraft((prev) => (prev ? `${prev} ${transcript}` : transcript));
      }
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    recognitionRef.current = rec;
    setListening(true);
    rec.start();
  };

  const handleStart = async (e) => {
    e.preventDefault();
    if (submitting || !selectedResumeId || !targetRole.trim()) return;
    setError("");
    setSubmitting(true);
    try {
      const res = await fetch(`${API_BASE_URL}/interview/start`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
        body: JSON.stringify({
          resumeId: selectedResumeId,
          targetRole: targetRole.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Failed to start interview");

      setSession(data.session);
      setQuestions(data.questions ?? []);
      setCurrentIndex(0);
      setAnswerDraft("");
    } catch (err) {
      setError(err.message || "Failed to start interview");
    } finally {
      setSubmitting(false);
    }
  };

  const saveCurrentAnswer = async () => {
    const currentQ = questions[currentIndex];
    if (!currentQ || !answerDraft.trim()) return true;

    const res = await fetch(`${API_BASE_URL}/interview/${session.id}/answer`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json", ...getAuthHeaders() },
      body: JSON.stringify({
        questionId: currentQ.id,
        answerText: answerDraft.trim(),
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || "Failed to save answer");

    setQuestions((prev) =>
      prev.map((q) => (q.id === currentQ.id ? { ...q, answer_text: answerDraft.trim() } : q))
    );
    return true;
  };

  const goToIndex = (nextIdx) => {
    setCurrentIndex(nextIdx);
    setAnswerDraft(questions[nextIdx]?.answer_text || "");
  };

  const handleNext = async () => {
    setError("");
    setSubmitting(true);
    try {
      await saveCurrentAnswer();
      if (currentIndex < questions.length - 1) {
        goToIndex(currentIndex + 1);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handlePrev = () => {
    if (currentIndex > 0) goToIndex(currentIndex - 1);
  };

  const handleFinishAndScore = async () => {
    if (submitting) return;
    setError("");
    setSubmitting(true);
    try {
      await saveCurrentAnswer();
      const finRes = await fetch(`${API_BASE_URL}/interview/${session.id}/finish`, {
        method: "POST",
        credentials: "include",
        headers: { ...getAuthHeaders() },
      });
      const finData = await finRes.json().catch(() => ({}));
      if (!finRes.ok) throw new Error(finData.error || "Failed to finish interview");

      const scoreRes = await fetch(`${API_BASE_URL}/interview/${session.id}/score`, {
        method: "POST",
        credentials: "include",
        headers: { ...getAuthHeaders() },
      });
      const scoreData = await scoreRes.json().catch(() => ({}));
      if (!scoreRes.ok) throw new Error(scoreData.error || "Failed to score interview");

      setQuestions(scoreData.answers ?? questions);
      setSession(finData.session);
      await loadHistory();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const openHistoryDetail = async (sessionId) => {
    setError("");
    try {
      const res = await fetch(`${API_BASE_URL}/interview/${sessionId}`, {
        credentials: "include",
        headers: { ...getAuthHeaders() },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Failed to load session");
      setSelectedHistorySession(data);
    } catch (err) {
      setError(err.message);
    }
  };

  if (loading) {
    return (
      <DashboardLayout>
        <div className="space-y-4">
          <LoadingState label="Loading interview prep…" />
          <div className="h-36 rounded-xl bg-surface-muted border border-hairline animate-pulse" />
        </div>
      </DashboardLayout>
    );
  }

  if (session?.status === "completed") {
    const scored = questions.filter((q) => typeof q.score === "number");
    const avg =
      scored.length > 0
        ? (scored.reduce((a, b) => a + b.score, 0) / scored.length).toFixed(1)
        : "N/A";

    return (
      <DashboardLayout>
        <header className="mb-8 border-b border-hairline pb-6">
          <h1 className="font-geist text-3xl text-ink tracking-tight mb-1">
            Interview Report
          </h1>
          <p className="text-muted">
            Detailed feedback and model answers for {formatRoleTitle(session.target_role)}.
          </p>
        </header>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-4">
            <div className="bg-bone border border-hairline rounded-xl p-8 flex flex-col items-center text-center">
              <h2 className="text-xs uppercase tracking-wide text-muted mb-3">
                Average Score
              </h2>
              <div className="font-editorial text-4xl text-ink tracking-tight mb-2">
                {avg === "N/A" ? "N/A" : `${avg}/10`}
              </div>
              <p className="text-sm text-charcoal">
                {scored.length} of {questions.length} questions evaluated.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSession(null);
                  setQuestions([]);
                  setAnswerDraft("");
                }}
                className="mt-6 w-full bg-ink text-ink-contrast text-sm px-4 py-2.5 rounded-md hover:bg-ink-hover active:scale-[0.98] transition-all"
              >
                Start New Interview
              </button>
            </div>
          </div>

          <div className="lg:col-span-8 flex flex-col gap-4">
            {questions.map((q, idx) => (
              <section key={q.id} className="bg-bone border border-hairline rounded-xl p-6 space-y-3">
                <div className="flex justify-between items-start gap-4">
                  <p className="text-sm font-medium text-ink">
                    {idx + 1}. {q.question_text}
                  </p>
                  {typeof q.score === "number" && (
                    <span className="px-2.5 py-1 rounded-full text-xs bg-canvas border border-hairline text-ink shrink-0">
                      {q.score}/10
                    </span>
                  )}
                </div>
                <p className="text-xs text-charcoal">
                  <span className="font-medium text-ink">Your Answer:</span>{" "}
                  {q.answer_text || "(Skipped)"}
                </p>
                {q.feedback_json?.model_answer && (
                  <p className="text-xs text-pastel-green-ink bg-pastel-green p-3 rounded-lg">
                    <span className="font-medium">Model Answer:</span>{" "}
                    {q.feedback_json.model_answer}
                  </p>
                )}
                {q.feedback_json?.tips?.length > 0 && (
                  <p className="text-xs text-muted">
                    <span className="font-medium text-ink">Tips:</span>{" "}
                    {q.feedback_json.tips.join(" • ")}
                  </p>
                )}
              </section>
            ))}
          </div>
        </div>
      </DashboardLayout>
    );
  }

  if (session && questions.length > 0) {
    const q = questions[currentIndex];
    const progressPct = Math.round(((currentIndex + 1) / questions.length) * 100);

    return (
      <DashboardLayout>
        <header className="mb-8 border-b border-hairline pb-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h1 className="font-geist text-3xl text-ink tracking-tight mb-1">
              {formatRoleTitle(session.target_role)} Interview
            </h1>
            <p className="text-muted">
              Question {currentIndex + 1} of {questions.length}
            </p>
          </div>
          <div className="flex gap-2">
            <span className="px-2.5 py-1 rounded-full text-xs bg-bone border border-hairline text-ink capitalize">
              {q.question_type}
            </span>
            <span className="px-2.5 py-1 rounded-full text-xs bg-bone border border-hairline text-muted capitalize">
              {q.difficulty}
            </span>
          </div>
        </header>

        <div className="mb-6">
          <ProgressBar percent={progressPct} />
        </div>

        {error && (
          <div className="mb-6 p-4 rounded-xl bg-pastel-red border border-hairline text-sm text-pastel-red-ink flex items-center justify-between gap-4">
            <span className="flex items-center gap-2">
              <WarningCircle size={18} className="shrink-0" />
              {error}
            </span>
            <button
              type="button"
              onClick={handleFinishAndScore}
              className="px-3 py-1.5 rounded-md bg-ink text-ink-contrast text-xs hover:bg-ink-hover shrink-0"
            >
              Retry
            </button>
          </div>
        )}

        <section className="bg-bone border border-hairline rounded-xl p-6 space-y-4 mb-6">
          <p className="text-base font-medium text-ink">{q.question_text}</p>
          <textarea
            rows={6}
            maxLength={5000}
            value={answerDraft}
            onChange={(e) => setAnswerDraft(e.target.value)}
            placeholder="Type your answer here (max 5000 characters)…"
            className="w-full rounded-md border border-hairline bg-canvas p-3 text-sm text-ink focus:outline-none focus:ring-1 focus:ring-ink"
          />
          <div className="flex items-center justify-between text-xs text-muted">
            <span>{answerDraft.length} / 5000</span>
            {speechSupported && (
              <button
                type="button"
                onClick={toggleVoiceInput}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border text-xs transition-colors ${
                  listening
                    ? "bg-pastel-red border-hairline text-pastel-red-ink"
                    : "bg-canvas border-hairline text-ink hover:bg-bone"
                }`}
              >
                {listening ? <MicrophoneSlash size={14} /> : <Microphone size={14} />}
                {listening ? "Stop Mic" : "Voice Input"}
              </button>
            )}
          </div>
        </section>

        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={handlePrev}
            disabled={currentIndex === 0 || submitting}
            className="inline-flex items-center gap-1.5 border border-hairline bg-bone text-ink text-sm px-4 py-2.5 rounded-md hover:bg-canvas transition-all disabled:opacity-50"
          >
            <ArrowLeft size={16} />
            Previous
          </button>

          {currentIndex < questions.length - 1 ? (
            <button
              type="button"
              onClick={handleNext}
              disabled={submitting}
              className="inline-flex items-center gap-1.5 bg-ink text-ink-contrast text-sm px-4 py-2.5 rounded-md hover:bg-ink-hover active:scale-[0.98] transition-all disabled:opacity-50"
            >
              {submitting ? "Saving…" : "Save & Next"}
              <ArrowRight size={16} />
            </button>
          ) : (
            <button
              type="button"
              onClick={handleFinishAndScore}
              disabled={submitting}
              className="bg-ink text-ink-contrast text-sm px-4 py-2.5 rounded-md hover:bg-ink-hover active:scale-[0.98] transition-all disabled:opacity-50"
            >
              {submitting ? "Evaluating…" : "Finish & Score"}
            </button>
          )}
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <header className="mb-8 border-b border-hairline pb-6">
        <h1 className="font-geist text-3xl text-ink tracking-tight mb-1">Interview Prep</h1>
        <p className="text-muted">
          Select an analyzed resume and target role to practice with tailored mock questions.
        </p>
      </header>

      {error && (
        <div className="mb-6 flex items-start gap-2.5 bg-pastel-red border border-hairline rounded-xl p-4 text-sm text-pastel-red-ink">
          <WarningCircle size={18} className="shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      <form
        onSubmit={handleStart}
        className="bg-bone border border-hairline rounded-xl p-6 space-y-5 mb-8"
      >
        <div>
          <label
            htmlFor="resume-select"
            className="block text-xs uppercase tracking-wide text-muted mb-2"
          >
            Select Resume
          </label>
          <select
            id="resume-select"
            value={selectedResumeId}
            onChange={(e) => setSelectedResumeId(e.target.value)}
            required
            className="w-full md:w-96 border border-hairline rounded-md px-4 py-2.5 text-sm text-ink bg-canvas focus:outline-none focus:ring-1 focus:ring-ink"
          >
            {resumes.length === 0 && <option value="">No resumes uploaded yet</option>}
            {resumes.map((r) => (
              <option key={r.id} value={r.id}>
                Resume ({new Date(r.created_at).toLocaleDateString()})
                {r.score !== null ? ` — Score: ${r.score}` : ""}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="interview-target-role"
            className="block text-xs uppercase tracking-wide text-muted mb-2"
          >
            Target Role
          </label>
          <input
            id="interview-target-role"
            type="text"
            value={targetRole}
            onChange={(e) => setTargetRole(e.target.value)}
            placeholder="e.g. Full Stack Developer, AI Engineer"
            required
            className="w-full md:w-96 border border-hairline rounded-md px-4 py-2.5 text-sm text-ink bg-canvas focus:outline-none focus:ring-1 focus:ring-ink"
          />
        </div>

        <button
          type="submit"
          disabled={submitting || !selectedResumeId || !targetRole.trim()}
          className="bg-ink text-ink-contrast text-sm px-4 py-2.5 rounded-md hover:bg-ink-hover active:scale-[0.98] transition-all disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {submitting ? "Generating Questions…" : "Start Interview"}
        </button>
      </form>

      {history.length > 0 && (
        <section className="bg-bone border border-hairline rounded-xl p-6 space-y-5 mb-8">
          <h2 className="text-base font-medium text-ink">Interview History & Progress</h2>
          <div className="flex items-end gap-3 h-28 border-b border-hairline pb-2">
            {history
              .slice(0, 10)
              .reverse()
              .map((h) => (
                <div key={h.id} className="flex-1 flex flex-col items-center gap-1">
                  <div
                    className="w-full max-w-[32px] bg-ink rounded-t"
                    style={{ height: `${Math.max((h.avgScore ?? 0) * 10, 8)}%` }}
                    title={`${formatRoleTitle(h.target_role)}: ${h.avgScore ?? "N/A"}/10`}
                  />
                  <span className="text-[10px] text-muted">
                    {h.avgScore !== null ? `${h.avgScore}` : "-"}
                  </span>
                </div>
              ))}
          </div>

          <div className="divide-y divide-hairline">
            {history.map((h) => (
              <div key={h.id} className="py-3 flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-medium text-ink">
                    {formatRoleTitle(h.target_role)}
                  </p>
                  <p className="text-xs text-muted">
                    {new Date(h.created_at).toLocaleDateString()} • {h.status}
                  </p>
                </div>
                <div className="flex items-center gap-4">
                  <span className="font-editorial text-lg text-ink">
                    {h.avgScore !== null ? `${h.avgScore}/10` : "Unscored"}
                  </span>
                  <button
                    type="button"
                    onClick={() => openHistoryDetail(h.id)}
                    className="text-xs text-ink hover:underline"
                  >
                    View Details
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {selectedHistorySession && (
        <section className="bg-bone border border-hairline rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-medium text-ink">
              Session Details: {formatRoleTitle(selectedHistorySession.session?.target_role)}
            </h3>
            <button
              type="button"
              onClick={() => setSelectedHistorySession(null)}
              className="text-xs text-muted hover:text-ink"
            >
              Close
            </button>
          </div>
          <div className="space-y-3">
            {(selectedHistorySession.questions ?? []).map((q, idx) => (
              <div key={q.id} className="p-4 rounded-lg bg-canvas border border-hairline space-y-1.5">
                <p className="text-sm font-medium text-ink">
                  {idx + 1}. {q.question_text}
                </p>
                <p className="text-xs text-charcoal">
                  Answer: {q.answer_text || "(Skipped)"}
                </p>
                {q.feedback_json?.tips?.length > 0 && (
                  <p className="text-xs text-muted">
                    Tips: {q.feedback_json.tips.join(" • ")}
                  </p>
                )}
              </div>
            ))}
          </div>
        </section>
      )}
    </DashboardLayout>
  );
}
