import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import DashboardLayout from "../../components/layout/DashboardLayout";
import LoadingState from "../../components/common/LoadingState";
import EmptyState from "../../components/common/EmptyState";
import ProgressBar from "../../components/common/ProgressBar";
import QuestionCard from "../../components/common/QuestionCard";
import { ArrowLeft, ArrowRight, CheckCircle, Clock, ShieldCheck, VideoCamera, Warning } from "@phosphor-icons/react";
import { getSkillTestForAttempt, submitSkillTest } from "../../services/skillTestService";
import useProctoring from "../../hooks/useProctoring";

const configuredApiUrl = (import.meta.env.VITE_API_URL || "http://localhost:5000").replace(/\/+$/, "");
const normalizedApiUrl = configuredApiUrl.replace(/\/api(?:\/api)+$/i, "/api");
const API_BASE_URL = normalizedApiUrl.endsWith("/api") ? normalizedApiUrl : `${normalizedApiUrl}/api`;

async function proctorPost(path, body) {
  const token = localStorage.getItem("authToken");
  const res = await fetch(`${API_BASE_URL}${path}`, {
    method: "POST",
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  });
  return res.json().catch(() => ({}));
}

const DEFAULT_DURATION_SECONDS = 1800;
const MAX_VIOLATIONS = 5;

function formatTime(totalSeconds) {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export default function SkillTestStart() {
  const { testId } = useParams();
  const navigate = useNavigate();
  const [test, setTest] = useState(undefined);
  const [started, setStarted] = useState(false);
  const [starting, setStarting] = useState(false);
  const [cameraRequesting, setCameraRequesting] = useState(false);
  const [cameraInitialized, setCameraInitialized] = useState(false);
  const [cameraRetrying, setCameraRetrying] = useState(false);
  const [current, setCurrent] = useState(0);
  const [answers, setAnswers] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [secondsLeft, setSecondsLeft] = useState(DEFAULT_DURATION_SECONDS);
  const [violationCount, setViolationCount] = useState(0);
  const [proctorWarning, setProctorWarning] = useState("");
  const sessionIdRef = useRef(null);
  const lastEventAtRef = useRef({});

  const {
    videoRef,
    permissionStatus,
    faceCount,
    facePresent,
    error: cameraError,
    start: startCamera,
    stop: stopCamera,
  } = useProctoring();

  const submitAssessment = useCallback(
    async (status = "completed") => {
      if (submitting) return;
      setSubmitting(true);
      stopCamera();
      if (document.fullscreenElement) {
        document.exitFullscreen?.().catch(() => {});
      }
      try {
        if (sessionIdRef.current) {
          await proctorPost("/proctoring/finish", { sessionId: sessionIdRef.current, status }).catch(() => {});
        }
        const result = await submitSkillTest(testId, answers);
        navigate(result.passed ? "/skill-profile/gap-report" : `/skill-tests/${testId}/result`, { state: { result } });
      } catch {
        setError("Something went wrong submitting your assessment. Please try again.");
        setSubmitting(false);
      }
    },
    [answers, navigate, stopCamera, submitting, testId]
  );

  const logEvent = useCallback(
    (type, metadata = {}) => {
      const now = Date.now();
      if (now - (lastEventAtRef.current[type] || 0) < 3000) return;
      lastEventAtRef.current[type] = now;

      setViolationCount((c) => {
        const next = c + 1;
        if (next > MAX_VIOLATIONS) {
          submitAssessment("terminated");
        }
        return next;
      });
      setProctorWarning(`Proctoring alert: ${type.replace(/_/g, " ")}`);

      if (sessionIdRef.current) {
        proctorPost("/proctoring/events", { attemptId: sessionIdRef.current, type, metadata })
          .then((res) => {
            if (typeof res?.violationCount === "number") {
              setViolationCount(res.violationCount);
              if (res.violationCount > MAX_VIOLATIONS) submitAssessment("terminated");
            }
            if (res?.autoSubmit) submitAssessment("terminated");
          })
          .catch(() => {});
      }
    },
    [submitAssessment]
  );

  useEffect(() => {
    setTest(undefined);
    setStarted(false);
    setCurrent(0);
    setAnswers({});
    setViolationCount(0);
    setProctorWarning("");
    sessionIdRef.current = null;
    getSkillTestForAttempt(testId).then(setTest);
  }, [testId]);

  const beginTest = useCallback(() => {
    setStarted(true);
    const duration = (test?.durationMinutes || 30) * 60;
    setSecondsLeft(duration);
    proctorPost("/proctoring/start", { testId, durationSeconds: duration })
      .then((res) => {
        if (res?.session?.id) {
          sessionIdRef.current = res.session.id;
          if (res.session.expires_at) {
            const remaining = Math.max(
              0,
              Math.floor((new Date(res.session.expires_at).getTime() - Date.now()) / 1000)
            );
            setSecondsLeft(remaining);
          }
        }
      })
      .catch(() => {});
  }, [test?.durationMinutes, testId]);

  const openCameraAndBeginTest = async () => {
    if (starting) return;
    setStarting(true);
    setCameraRequesting(true);
    document.documentElement.requestFullscreen?.().catch(() => {});
    try {
      const cameraReady = await startCamera();
      if (cameraReady) setCameraInitialized(true);
      else setStarting(false);
    } finally {
      setCameraRequesting(false);
    }
  };

  const retryCamera = async () => {
    if (cameraRetrying) return;
    setCameraRetrying(true);
    stopCamera();
    try {
      await startCamera();
    } finally {
      setCameraRetrying(false);
    }
  };

  useEffect(() => {
    if (!starting || !cameraInitialized || !facePresent || started) return;
    setStarting(false);
    setCameraInitialized(false);
    beginTest();
  }, [beginTest, cameraInitialized, facePresent, started, starting]);

  // Face presence / multiple faces monitoring (require sustained 2.5s for no_face to avoid startup/blink false positives)
  useEffect(() => {
    if (!started || submitting || permissionStatus !== "granted") return undefined;
    if (!facePresent) {
      const timer = setTimeout(() => {
        logEvent("no_face");
      }, 2500);
      return () => clearTimeout(timer);
    }
    if (faceCount > 1) {
      logEvent("multiple_faces", { faceCount });
    } else {
      setProctorWarning((prev) => (prev.includes("no face") || prev.includes("multiple faces") ? "" : prev));
    }
    return undefined;
  }, [faceCount, facePresent, logEvent, permissionStatus, started, submitting]);

  // Tab switch & fullscreen exit monitoring
  useEffect(() => {
    if (!started || submitting) return undefined;
    const onVisibility = () => {
      if (document.hidden) {
        logEvent("tab_switch");
      } else {
        setProctorWarning((prev) => (prev.includes("tab switch") ? "" : prev));
      }
    };
    const onBlur = () => logEvent("tab_switch");
    const onFocus = () => {
      setProctorWarning((prev) => (prev.includes("tab switch") ? "" : prev));
    };
    const onFullscreen = () => {
      if (!document.fullscreenElement) {
        logEvent("fullscreen_exit");
      } else {
        setProctorWarning((prev) => (prev.includes("fullscreen exit") ? "" : prev));
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("blur", onBlur);
    window.addEventListener("focus", onFocus);
    document.addEventListener("fullscreenchange", onFullscreen);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("fullscreenchange", onFullscreen);
    };
  }, [logEvent, started, submitting]);

  // Server-synced countdown timer
  useEffect(() => {
    if (!started || submitting || !facePresent || permissionStatus !== "granted") return undefined;
    const timer = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          submitAssessment("expired");
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [facePresent, permissionStatus, started, submitting, submitAssessment]);

  if (test === undefined) {
    return (
      <DashboardLayout hideSidebar>
        <LoadingState label="Loading assessment…" />
      </DashboardLayout>
    );
  }

  if (test === null) {
    return (
      <DashboardLayout hideSidebar>
        <EmptyState
          title="Assessment not found"
          description="This skill test doesn't exist or may have been removed."
          actionLabel="Back to Assessments"
          onAction={() => navigate("/skill-tests")}
        />
      </DashboardLayout>
    );
  }

  if (started && (permissionStatus !== "granted" || !facePresent) && !submitting) {
    return (
      <DashboardLayout hideSidebar>
        <video ref={videoRef} autoPlay muted playsInline className="fixed bottom-6 right-6 z-[60] w-48 aspect-video rounded-lg bg-ink object-cover shadow-xl" />
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/80 p-4" role="alertdialog" aria-modal="true">
          <div className="w-full max-w-md rounded-xl border border-hairline bg-bone p-7 text-center shadow-xl">
            <VideoCamera size={30} className="mx-auto mb-3 text-ink" />
            <h1 className="text-xl font-medium text-ink">Camera required to continue</h1>
            <p className="mt-2 text-sm text-muted">
              {cameraError ||
                (permissionStatus !== "granted"
                  ? "The camera is not available. Reconnect it to continue."
                  : "Keep your face clearly visible in the camera preview. The assessment is locked until your face is detected.")}
            </p>
            <button
              type="button"
              onClick={retryCamera}
              disabled={cameraRetrying}
              className="mt-6 rounded-md bg-ink px-5 py-2.5 text-sm text-ink-contrast hover:bg-ink-hover disabled:opacity-50"
            >
              {cameraRetrying ? "Reconnecting camera…" : "Retry camera"}
            </button>
            <button
              type="button"
              onClick={() => {
                stopCamera();
                if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
                navigate("/skill-tests");
              }}
              className="mt-4 block w-full text-sm text-muted hover:text-ink"
            >
              Exit assessment
            </button>
          </div>
        </div>
      </DashboardLayout>
    );
  }

  if (!started) {
    return (
      <DashboardLayout hideSidebar>
        <div className="max-w-xl mx-auto bg-bone border border-hairline rounded-xl p-8 space-y-5">
          <div className="flex items-center gap-3">
            <ShieldCheck size={24} className="text-ink" />
            <h2 className="text-lg font-medium text-ink">{test.title} — Proctoring Setup</h2>
          </div>
          <p className="text-sm text-charcoal leading-relaxed">
            This assessment uses camera proctoring. <strong>Video is processed in the browser only, never uploaded, and only events are logged.</strong>
          </p>
          {cameraError && (
            <p className="text-sm text-pastel-red-ink">
              {cameraError}
            </p>
          )}
          <video ref={videoRef} autoPlay muted playsInline className="w-full max-h-64 rounded-lg bg-ink object-cover" />
          {starting && !cameraError && (
            <p className="text-sm text-muted">
              {cameraInitialized
                ? "Keep your face clearly visible in the camera preview to continue."
                : "Opening the camera and preparing proctoring…"}
            </p>
          )}
          <div className="flex items-center gap-3 pt-2">
            <button
              type="button"
              onClick={openCameraAndBeginTest}
              disabled={starting}
              className="px-5 py-2.5 bg-ink text-ink-contrast rounded-md text-sm hover:bg-ink-hover disabled:opacity-50"
            >
              {starting ? (cameraInitialized ? "Waiting for face…" : "Opening Camera…") : "Open Camera & Start Assessment"}
            </button>
            <button
              type="button"
              onClick={() => {
                stopCamera();
                if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
                navigate("/skill-tests");
              }}
              disabled={cameraRequesting}
              className="px-4 py-2.5 border border-hairline rounded-md text-sm text-charcoal hover:bg-surface"
            >
              Cancel
            </button>
          </div>
        </div>
      </DashboardLayout>
    );
  }

  const total = test.questions.length;
  const question = test.questions[current];
  const progressPercent = Math.round(((current + 1) / total) * 100);
  const selectedValue = answers[question.id];
  const isLastQuestion = current === total - 1;

  const handleSelect = (value) => {
    setAnswers((prev) => ({ ...prev, [question.id]: value }));
    setError("");
  };

  const handleBack = () => {
    if (current > 0) setCurrent((c) => c - 1);
  };

  const handleNext = () => {
    if (!selectedValue) {
      setError("Please select an option before continuing.");
      return;
    }
    setCurrent((c) => c + 1);
  };

  const handleSubmit = () => {
    if (!selectedValue) {
      setError("Please select an option before submitting.");
      return;
    }
    submitAssessment("completed");
  };

  return (
    <DashboardLayout hideSidebar>
      <div className="w-full bg-bone border border-hairline rounded-xl flex flex-col mb-10">
        <ProgressBar percent={progressPercent} className="rounded-t-xl rounded-b-none" />
        <div className="px-6 py-4 flex flex-wrap justify-between items-center gap-4">
          <div>
            <h2 className="text-base font-medium text-ink">{test.title} Assessment</h2>
            <span className="text-sm text-muted">
              Question {current + 1} of {total}
            </span>
          </div>

          <div className="flex items-center gap-4">
            <div className="flex items-center gap-1.5 text-sm font-medium text-ink bg-surface px-3 py-1.5 rounded-md border border-hairline">
              <Clock size={16} />
              <span>{formatTime(secondsLeft)}</span>
            </div>

            <div className="flex items-center gap-1.5 text-xs text-muted">
              <VideoCamera size={16} />
              <span>{permissionStatus === "granted" ? "Camera On" : cameraError || permissionStatus}</span>
            </div>

            <div className="flex items-center gap-1 text-xs text-pastel-red-ink bg-pastel-red/20 px-2.5 py-1 rounded-md">
              <Warning size={14} />
              <span>Warnings: {violationCount}/{MAX_VIOLATIONS}</span>
            </div>

            <button type="button" onClick={() => navigate("/skill-tests")} className="text-sm text-muted hover:text-ink transition-colors">
              Exit
            </button>
          </div>
        </div>
      </div>

      {proctorWarning && (
        <div className="max-w-2xl mx-auto mb-4 px-4 py-2.5 rounded-md bg-pastel-red/15 border border-pastel-red/30 text-sm text-pastel-red-ink flex items-center gap-2">
          <Warning size={16} />
          <span>{proctorWarning}</span>
        </div>
      )}

      <div className="flex flex-col lg:flex-row items-start justify-center gap-6">
        <div className="w-full max-w-2xl bg-bone border border-hairline rounded-xl p-10">
          <QuestionCard prompt={question.prompt} options={question.options} selectedValue={selectedValue} onSelect={handleSelect} />

          {error && <p className="text-sm text-pastel-red-ink mt-4">{error}</p>}

          <div className="flex justify-between items-center pt-6 mt-6 border-t border-hairline">
            <button
              className="px-4 py-2 border border-hairline rounded-md text-charcoal text-sm hover:bg-bone transition-colors flex items-center gap-2 disabled:opacity-40 disabled:pointer-events-none"
              type="button"
              onClick={handleBack}
              disabled={current === 0}
            >
              <ArrowLeft size={16} />
              Previous
            </button>
            {isLastQuestion ? (
              <button
                className="px-4 py-2 bg-ink text-ink-contrast rounded-md text-sm hover:bg-ink-hover active:scale-[0.98] transition-all flex items-center gap-2 disabled:opacity-60"
                type="button"
                onClick={handleSubmit}
                disabled={submitting}
              >
                {submitting ? "Submitting…" : "Submit"}
                <CheckCircle size={16} />
              </button>
            ) : (
              <button
                className="px-4 py-2 bg-ink text-ink-contrast rounded-md text-sm hover:bg-ink-hover active:scale-[0.98] transition-all flex items-center gap-2"
                type="button"
                onClick={handleNext}
              >
                Next
                <ArrowRight size={16} />
              </button>
            )}
          </div>
        </div>

        <div className="w-full lg:w-56 bg-bone border border-hairline rounded-xl p-3">
          <p className="text-xs font-medium text-muted mb-2">Proctoring Camera</p>
          <video
            ref={videoRef}
            autoPlay
            muted
            playsInline
            className="w-full aspect-video rounded-lg bg-surface object-cover"
          />
        </div>
      </div>
    </DashboardLayout>
  );
}
