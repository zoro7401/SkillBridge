import { useEffect, useState, useRef } from "react";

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
        const [activeRes, resumesRes, historyRes] = await Promise.all([
          fetch(`${API_BASE_URL}/interview/active`, { credentials: "include", headers: { ...getAuthHeaders() } }),
          fetch(`${API_BASE_URL}/resume/list`, { credentials: "include", headers: { ...getAuthHeaders() } }),
          fetch(`${API_BASE_URL}/interview/history`, { credentials: "include", headers: { ...getAuthHeaders() } }),
        ]);

        if (resumesRes.ok) {
          const rData = await resumesRes.json();
          if (active) {
            const list = rData.resumes ?? [];
            setResumes(list);
            if (list.length > 0) setSelectedResumeId(list[0].id);
          }
        }

        if (historyRes.ok) {
          const hData = await historyRes.json();
          if (active) setHistory(hData.sessions ?? []);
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
    if (!selectedResumeId || !targetRole.trim()) return;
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
    return <div className="p-6 text-sm text-gray-600">Loading interview prep...</div>;
  }

  if (session?.status === "completed") {
    const scored = questions.filter((q) => typeof q.score === "number");
    const avg =
      scored.length > 0
        ? (scored.reduce((a, b) => a + b.score, 0) / scored.length).toFixed(1)
        : "N/A";

    return (
      <div className="max-w-4xl mx-auto p-6 space-y-6">
        <div className="bg-white rounded-xl border border-gray-200 p-6 flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Interview Completed</h1>
            <p className="text-sm text-gray-600 mt-1">
              Role: <span className="font-semibold">{session.target_role}</span> — Average Score:{" "}
              <span className="font-semibold text-indigo-600">{avg} / 10</span>
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setSession(null);
              setQuestions([]);
              setAnswerDraft("");
            }}
            className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-medium hover:bg-indigo-700"
          >
            Start New Interview
          </button>
        </div>

        <div className="space-y-4">
          {questions.map((q, idx) => (
            <div key={q.id} className="bg-white rounded-xl border border-gray-200 p-5 space-y-2">
              <div className="flex justify-between items-start gap-4">
                <p className="text-sm font-semibold text-gray-900">
                  {idx + 1}. {q.question_text}
                </p>
                {typeof q.score === "number" && (
                  <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-indigo-50 text-indigo-700">
                    {q.score}/10
                  </span>
                )}
              </div>
              <p className="text-xs text-gray-600">
                <span className="font-medium">Your Answer:</span> {q.answer_text || "(Skipped)"}
              </p>
              {q.feedback_json?.model_answer && (
                <p className="text-xs text-emerald-700 bg-emerald-50 p-2.5 rounded-lg">
                  <span className="font-medium">Model Answer:</span> {q.feedback_json.model_answer}
                </p>
              )}
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (session && questions.length > 0) {
    const q = questions[currentIndex];
    const progressPct = Math.round(((currentIndex + 1) / questions.length) * 100);

    return (
      <div className="max-w-3xl mx-auto p-6 space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold text-gray-900">
              Mock Interview: {session.target_role}
            </h1>
            <p className="text-xs text-gray-500">
              Question {currentIndex + 1} of {questions.length}
            </p>
          </div>
          <div className="flex gap-2">
            <span className="px-2.5 py-1 rounded-full text-xs font-medium bg-indigo-50 text-indigo-700 capitalize">
              {q.question_type}
            </span>
            <span className="px-2.5 py-1 rounded-full text-xs font-medium bg-gray-100 text-gray-700 capitalize">
              {q.difficulty}
            </span>
          </div>
        </div>

        <div className="w-full h-2 bg-gray-200 rounded-full overflow-hidden">
          <div className="h-full bg-indigo-600 transition-all" style={{ width: `${progressPct}%` }} />
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700 flex items-center justify-between">
            <span>{error}</span>
            <button
              type="button"
              onClick={handleFinishAndScore}
              className="ml-3 px-3 py-1 rounded bg-red-600 text-white text-xs font-medium"
            >
              Retry
            </button>
          </div>
        )}

        <div className="bg-white rounded-xl border border-gray-200 p-6 space-y-4">
          <p className="text-base font-medium text-gray-900">{q.question_text}</p>
          <textarea
            rows={6}
            maxLength={5000}
            value={answerDraft}
            onChange={(e) => setAnswerDraft(e.target.value)}
            placeholder="Type your answer here (max 5000 characters)..."
            className="w-full rounded-lg border border-gray-300 p-3 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
          <div className="flex items-center justify-between text-xs text-gray-500">
            <span>{answerDraft.length} / 5000</span>
            {speechSupported && (
              <button
                type="button"
                onClick={toggleVoiceInput}
                className={`px-3 py-1.5 rounded-lg border text-xs font-medium ${
                  listening
                    ? "bg-rose-50 border-rose-300 text-rose-700"
                    : "bg-gray-50 border-gray-300 text-gray-700 hover:bg-gray-100"
                }`}
              >
                {listening ? "Stop Mic" : "Voice Input"}
              </button>
            )}
          </div>
        </div>

        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={handlePrev}
            disabled={currentIndex === 0 || submitting}
            className="px-4 py-2 rounded-lg border border-gray-300 text-sm font-medium text-gray-700 disabled:opacity-50"
          >
            Previous
          </button>

          <div className="flex gap-3">
            {currentIndex < questions.length - 1 ? (
              <button
                type="button"
                onClick={handleNext}
                disabled={submitting}
                className="px-5 py-2 rounded-lg bg-indigo-600 text-white text-sm font-medium hover:bg-indigo-700 disabled:opacity-50"
              >
                {submitting ? "Saving..." : "Save & Next"}
              </button>
            ) : (
              <button
                type="button"
                onClick={handleFinishAndScore}
                disabled={submitting}
                className="px-5 py-2 rounded-lg bg-emerald-600 text-white text-sm font-medium hover:bg-emerald-700 disabled:opacity-50"
              >
                {submitting ? "Scoring..." : "Finish & Score"}
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto p-6 space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">AI Interview Prep</h1>
        <p className="text-sm text-gray-600 mt-1">
          Select an analyzed resume and target role to generate a tailored mock interview.
        </p>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
          {error}
        </div>
      )}

      <form
        onSubmit={handleStart}
        className="bg-white rounded-xl border border-gray-200 p-6 space-y-4"
      >
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Select Resume</label>
          <select
            value={selectedResumeId}
            onChange={(e) => setSelectedResumeId(e.target.value)}
            required
            className="w-full rounded-lg border border-gray-300 p-2.5 text-sm"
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
          <label className="block text-sm font-medium text-gray-700 mb-1">Target Role</label>
          <input
            type="text"
            value={targetRole}
            onChange={(e) => setTargetRole(e.target.value)}
            placeholder="e.g. Full Stack Developer, Data Analyst"
            required
            className="w-full rounded-lg border border-gray-300 p-2.5 text-sm"
          />
        </div>

        <button
          type="submit"
          disabled={submitting || !selectedResumeId || !targetRole.trim()}
          className="px-5 py-2.5 rounded-lg bg-indigo-600 text-white text-sm font-medium hover:bg-indigo-700 disabled:opacity-50"
        >
          {submitting ? "Generating Questions..." : "Start Interview"}
        </button>
      </form>

      {/* History & Progress Chart */}
      {history.length > 0 && (
        <div className="bg-white rounded-xl border border-gray-200 p-6 space-y-4">
          <h2 className="text-lg font-semibold text-gray-900">Interview History & Progress</h2>
          <div className="flex items-end gap-3 h-28 border-b border-gray-200 pb-2">
            {history
              .slice(0, 10)
              .reverse()
              .map((h) => (
                <div key={h.id} className="flex-1 flex flex-col items-center gap-1">
                  <div
                    className="w-full max-w-[32px] bg-indigo-500 rounded-t"
                    style={{ height: `${Math.max((h.avgScore ?? 0) * 10, 8)}%` }}
                    title={`${h.target_role}: ${h.avgScore ?? "N/A"}/10`}
                  />
                  <span className="text-[10px] text-gray-500">
                    {h.avgScore !== null ? `${h.avgScore}` : "-"}
                  </span>
                </div>
              ))}
          </div>

          <div className="divide-y divide-gray-100">
            {history.map((h) => (
              <div key={h.id} className="py-3 flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-gray-900">{h.target_role}</p>
                  <p className="text-xs text-gray-500">
                    {new Date(h.created_at).toLocaleDateString()} • {h.status}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-sm font-semibold text-indigo-600">
                    {h.avgScore !== null ? `${h.avgScore}/10` : "Unscored"}
                  </span>
                  <button
                    type="button"
                    onClick={() => openHistoryDetail(h.id)}
                    className="text-xs font-medium text-indigo-600 hover:underline"
                  >
                    View Details
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {selectedHistorySession && (
        <div className="bg-white rounded-xl border border-gray-200 p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold text-gray-900">
              Session Details: {selectedHistorySession.session?.target_role}
            </h3>
            <button
              type="button"
              onClick={() => setSelectedHistorySession(null)}
              className="text-xs text-gray-500 hover:text-gray-800"
            >
              Close
            </button>
          </div>
          <div className="space-y-3">
            {(selectedHistorySession.questions ?? []).map((q, idx) => (
              <div key={q.id} className="p-3 rounded-lg bg-gray-50 space-y-1">
                <p className="text-sm font-medium text-gray-900">
                  {idx + 1}. {q.question_text}
                </p>
                <p className="text-xs text-gray-600">
                  Answer: {q.answer_text || "(Skipped)"}
                </p>
                {q.feedback_json?.tips?.length > 0 && (
                  <p className="text-xs text-indigo-700">
                    Tips: {q.feedback_json.tips.join(" • ")}
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
