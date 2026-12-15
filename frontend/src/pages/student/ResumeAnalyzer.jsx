import { useState, useRef } from "react";
import DashboardLayout from "../../components/layout/DashboardLayout";
import LoadingState from "../../components/common/LoadingState";
import ProgressBar from "../../components/common/ProgressBar";
import { UploadSimple, CheckCircle, WarningCircle } from "@phosphor-icons/react";

const API_BASE_URL =
  import.meta.env.VITE_API_URL || "http://localhost:5000/api";

const getAuthHeaders = () => {
  const token = localStorage.getItem("authToken");
  return token ? { Authorization: `Bearer ${token}` } : {};
};

const SECTION_LABELS = {
  format: "Format & Readability",
  keywords: "Keywords & Skills",
  impact: "Impact & Metrics",
  completeness: "Completeness",
};

const formatRoleTitle = (role = "") =>
  String(role)
    .replace(/[-_]+/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .trim();

export default function ResumeAnalyzer() {
  const [file, setFile] = useState(null);
  const [dragActive, setDragActive] = useState(false);
  const [status, setStatus] = useState("idle"); // idle | uploading | analyzing | done | error
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);
  const inputRef = useRef(null);

  const handleFileSelect = (selected) => {
    if (!selected) return;
    setError("");
    setFile(selected);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setDragActive(false);
    const dropped = e.dataTransfer?.files?.[0];
    if (dropped) handleFileSelect(dropped);
  };

  const isBusy = status === "uploading" || status === "analyzing";

  const handleAnalyze = async () => {
    if (!file || isBusy) return;
    setError("");
    setResult(null);

    try {
      setStatus("uploading");
      const formData = new FormData();
      formData.append("file", file);

      const uploadRes = await fetch(`${API_BASE_URL}/resume/upload`, {
        method: "POST",
        credentials: "include",
        headers: { ...getAuthHeaders() },
        body: formData,
      });
      const uploadData = await uploadRes.json().catch(() => ({}));
      if (!uploadRes.ok) {
        throw new Error(uploadData.error || "Failed to upload resume");
      }

      setStatus("analyzing");
      const analyzeRes = await fetch(`${API_BASE_URL}/resume/analyze`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
        body: JSON.stringify({ resumeId: uploadData.resumeId }),
      });
      const analyzeData = await analyzeRes.json().catch(() => ({}));
      if (!analyzeRes.ok) {
        throw new Error(analyzeData.error || "Failed to analyze resume");
      }

      setResult(analyzeData);
      setStatus("done");
    } catch (err) {
      setError(err.message || "Something went wrong");
      setStatus("error");
    }
  };

  const analysis = result?.analysis;
  const roleGap = result?.roleGap;
  const missingTrending = result?.missingTrendingSkills ?? [];

  return (
    <DashboardLayout>
      <header className="mb-8 border-b border-hairline pb-6">
        <h1 className="font-geist text-3xl text-ink tracking-tight mb-1">Resume Analyzer</h1>
        <p className="text-muted">
          Upload your resume (PDF or DOCX, max 5 MB) for ATS scoring, skill extraction, and role-gap insights.
        </p>
      </header>

      <section className="mb-8">
        <label className="block text-xs uppercase tracking-wide text-muted mb-2">
          Resume File
        </label>
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={handleDrop}
          onClick={() => inputRef.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              inputRef.current?.click();
            }
          }}
          className={`border border-dashed rounded-xl p-8 text-center cursor-pointer transition-colors ${
            dragActive
              ? "border-ink bg-canvas"
              : "border-hairline bg-bone hover:border-ink"
          }`}
        >
          <input
            ref={inputRef}
            type="file"
            accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            className="hidden"
            onChange={(e) => handleFileSelect(e.target.files?.[0])}
          />
          <UploadSimple size={24} className="mx-auto text-muted mb-2" />
          <p className="text-sm font-medium text-ink">
            {file ? file.name : "Drag & drop your resume here, or click to browse"}
          </p>
          <p className="text-xs text-muted mt-1">Text-based PDF or DOCX up to 5 MB</p>
        </div>

        <div className="mt-4 flex items-center gap-3">
          <button
            type="button"
            onClick={handleAnalyze}
            disabled={!file || isBusy}
            className="bg-ink text-ink-contrast text-sm px-4 py-2.5 rounded-md hover:bg-ink-hover active:scale-[0.98] transition-all disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {status === "uploading"
              ? "Uploading…"
              : status === "analyzing"
                ? "Analyzing with AI…"
                : "Upload & Analyze"}
          </button>
        </div>
      </section>

      {isBusy && (
        <div className="mb-8 space-y-4">
          <LoadingState
            label={
              status === "uploading"
                ? "Reading & parsing resume…"
                : "Extracting skills & scoring resume…"
            }
          />
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3 animate-pulse">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-24 rounded-xl bg-surface-muted border border-hairline" />
            ))}
          </div>
        </div>
      )}

      {error && (
        <div className="mb-8 flex items-start gap-2.5 bg-pastel-red border border-hairline rounded-xl p-4 text-sm text-pastel-red-ink">
          <WarningCircle size={18} className="shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {analysis && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Score Hero Card */}
          <div className="lg:col-span-4">
            <div className="bg-bone border border-hairline rounded-xl p-8 flex flex-col items-center text-center">
              <h2 className="text-xs uppercase tracking-wide text-muted mb-3">
                Overall ATS Score
              </h2>
              <div className="font-editorial text-4xl text-ink tracking-tight mb-2">
                {analysis.overall_score}/100
              </div>
              <p className="text-sm text-charcoal">
                {(analysis.skills || []).length} skills extracted from your resume.
              </p>
            </div>
          </div>

          {/* Section Breakdown */}
          <div className="lg:col-span-8 flex flex-col gap-6">
            <section className="bg-bone border border-hairline rounded-xl p-6 space-y-4">
              <h3 className="text-base font-medium text-ink">Section Breakdown</h3>
              {Object.entries(analysis.section_scores || {}).map(([key, val]) => (
                <div key={key} className="space-y-1.5">
                  <div className="flex justify-between text-sm">
                    <span className="text-ink">{SECTION_LABELS[key] || key}</span>
                    <span className="text-muted">{val.score}/100</span>
                  </div>
                  <ProgressBar percent={val.score} className="bg-canvas" />
                  <p className="text-xs text-muted">{val.reason}</p>
                </div>
              ))}
            </section>

            {/* Extracted Skills */}
            <section className="bg-bone border border-hairline rounded-xl p-6">
              <h3 className="text-base font-medium text-ink mb-4">
                Extracted Skills ({analysis.skills?.length || 0})
              </h3>
              {(analysis.skills || []).length === 0 ? (
                <p className="text-sm text-muted">No skills detected in this resume.</p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {(analysis.skills || []).map((skill) => (
                    <span
                      key={skill}
                      className="px-3 py-1 rounded-full text-xs bg-canvas border border-hairline text-ink"
                    >
                      {skill}
                    </span>
                  ))}
                </div>
              )}
            </section>

            {/* Target Role Gap & Missing Trending Skills */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <section className="bg-bone border border-hairline rounded-xl p-6 space-y-3">
                <h3 className="text-base font-medium text-ink">Target Role Gap</h3>
                {roleGap ? (
                  <>
                    <p className="text-sm text-charcoal">
                      Target Role:{" "}
                      <span className="font-medium text-ink">
                        {formatRoleTitle(roleGap.targetRole)}
                      </span>
                      {roleGap.matchPercentage !== null && (
                        <span className="ml-2 text-muted">
                          ({roleGap.matchPercentage}% match)
                        </span>
                      )}
                    </p>
                    {roleGap.missingSkills?.length > 0 ? (
                      <div className="flex flex-wrap gap-2">
                        {roleGap.missingSkills.map((s) => (
                          <span
                            key={s}
                            className="px-2.5 py-1 rounded-full text-xs bg-pastel-yellow text-pastel-yellow-ink"
                          >
                            Missing: {s}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <p className="text-sm text-muted flex items-center gap-2">
                        <CheckCircle size={16} weight="fill" className="text-pastel-green-ink shrink-0" />
                        No missing skills found for this target role.
                      </p>
                    )}
                  </>
                ) : (
                  <p className="text-sm text-muted">
                    Select a target role in Skill Gap to see your role-gap breakdown.
                  </p>
                )}
              </section>

              <section className="bg-bone border border-hairline rounded-xl p-6 space-y-3">
                <h3 className="text-base font-medium text-ink">Missing Trending Skills</h3>
                {missingTrending.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {missingTrending.map((item) => (
                      <span
                        key={item.skill}
                        className="px-2.5 py-1 rounded-full text-xs bg-pastel-red text-pastel-red-ink"
                      >
                        {item.skill} ({item.count})
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-muted">
                    Your resume already covers the top trending skills.
                  </p>
                )}
              </section>
            </div>

            {/* Suggestions */}
            <section className="bg-bone border border-hairline rounded-xl p-6">
              <h3 className="text-base font-medium text-ink mb-3">Actionable Suggestions</h3>
              {(analysis.suggestions || []).length === 0 ? (
                <p className="text-sm text-muted">No additional suggestions.</p>
              ) : (
                <ul className="list-disc pl-5 space-y-1.5 text-sm text-charcoal">
                  {(analysis.suggestions || []).map((tip, idx) => (
                    <li key={idx}>{tip}</li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
