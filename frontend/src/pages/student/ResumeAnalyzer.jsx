import { useState, useRef } from "react";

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

  const handleAnalyze = async () => {
    if (!file) return;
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
  const isBusy = status === "uploading" || status === "analyzing";

  return (
    <div className="max-w-5xl mx-auto p-6 space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">AI Resume Analyzer</h1>
        <p className="text-sm text-gray-600 mt-1">
          Upload your resume (PDF or DOCX, max 5 MB) for ATS scoring, skill extraction, and role-gap insights.
        </p>
      </div>

      {/* Upload Dropzone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragActive(true);
        }}
        onDragLeave={() => setDragActive(false)}
        onDrop={handleDrop}
        onClick={() => inputRef.current?.click()}
        className={`border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-colors ${
          dragActive
            ? "border-indigo-500 bg-indigo-50"
            : "border-gray-300 bg-white hover:border-indigo-400"
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
          className="hidden"
          onChange={(e) => handleFileSelect(e.target.files?.[0])}
        />
        <p className="text-sm font-medium text-gray-800">
          {file ? file.name : "Drag & drop your resume here, or click to browse"}
        </p>
        <p className="text-xs text-gray-500 mt-1">Text-based PDF or DOCX up to 5 MB</p>
      </div>

      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={handleAnalyze}
          disabled={!file || isBusy}
          className="px-5 py-2.5 rounded-lg bg-indigo-600 text-white text-sm font-medium hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {status === "uploading"
            ? "Uploading..."
            : status === "analyzing"
              ? "Analyzing with AI..."
              : "Upload & Analyze"}
        </button>
      </div>

      {error && (
        <div className="p-4 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
          {error}
        </div>
      )}

      {analysis && (
        <div className="space-y-6">
          {/* Score Gauge & Section Breakdown */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="bg-white rounded-xl border border-gray-200 p-6 flex flex-col items-center justify-center">
              <span className="text-xs font-semibold uppercase tracking-wider text-gray-500">
                Overall Score
              </span>
              <div className="mt-3 w-28 h-28 rounded-full border-8 border-indigo-600 flex items-center justify-center">
                <span className="text-3xl font-bold text-gray-900">
                  {analysis.overall_score}
                </span>
              </div>
              <span className="text-xs text-gray-500 mt-2">out of 100</span>
            </div>

            <div className="md:col-span-2 bg-white rounded-xl border border-gray-200 p-6 space-y-4">
              <h2 className="text-base font-semibold text-gray-900">Section Breakdown</h2>
              {Object.entries(analysis.section_scores || {}).map(([key, val]) => (
                <div key={key} className="space-y-1">
                  <div className="flex justify-between text-sm">
                    <span className="font-medium text-gray-800">
                      {SECTION_LABELS[key] || key}
                    </span>
                    <span className="font-semibold text-indigo-600">{val.score}/100</span>
                  </div>
                  <div className="w-full h-2 bg-gray-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-indigo-600 rounded-full"
                      style={{ width: `${val.score}%` }}
                    />
                  </div>
                  <p className="text-xs text-gray-600">{val.reason}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Extracted Skills */}
          <div className="bg-white rounded-xl border border-gray-200 p-6">
            <h2 className="text-base font-semibold text-gray-900 mb-3">
              Extracted Skills ({analysis.skills?.length || 0})
            </h2>
            <div className="flex flex-wrap gap-2">
              {(analysis.skills || []).map((skill) => (
                <span
                  key={skill}
                  className="px-3 py-1 rounded-full text-xs font-medium bg-indigo-50 text-indigo-700 border border-indigo-200"
                >
                  {skill}
                </span>
              ))}
            </div>
          </div>

          {/* Role Gap & Missing Trending Skills */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-white rounded-xl border border-gray-200 p-6 space-y-3">
              <h2 className="text-base font-semibold text-gray-900">Target Role Gap</h2>
              {roleGap ? (
                <>
                  <p className="text-sm text-gray-700">
                    Target Role: <span className="font-semibold">{roleGap.targetRole}</span>
                    {roleGap.matchPercentage !== null && (
                      <span className="ml-2 text-indigo-600 font-semibold">
                        ({roleGap.matchPercentage}% match)
                      </span>
                    )}
                  </p>
                  {roleGap.missingSkills?.length > 0 ? (
                    <div className="flex flex-wrap gap-2">
                      {roleGap.missingSkills.map((s) => (
                        <span
                          key={s}
                          className="px-2.5 py-1 rounded-full text-xs bg-amber-50 text-amber-800 border border-amber-200"
                        >
                          Missing: {s}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-gray-500">
                      No missing skills found for this target role.
                    </p>
                  )}
                </>
              ) : (
                <p className="text-sm text-gray-500">
                  Select a target role in your profile to see your role-gap breakdown.
                </p>
              )}
            </div>

            <div className="bg-white rounded-xl border border-gray-200 p-6 space-y-3">
              <h2 className="text-base font-semibold text-gray-900">
                Missing Trending Skills
              </h2>
              {missingTrending.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {missingTrending.map((item) => (
                    <span
                      key={item.skill}
                      className="px-2.5 py-1 rounded-full text-xs bg-rose-50 text-rose-700 border border-rose-200"
                    >
                      {item.skill} ({item.count})
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-gray-500">
                  Your resume already covers the top trending skills!
                </p>
              )}
            </div>
          </div>

          {/* Suggestions */}
          <div className="bg-white rounded-xl border border-gray-200 p-6">
            <h2 className="text-base font-semibold text-gray-900 mb-3">
              Actionable Suggestions
            </h2>
            <ul className="list-disc pl-5 space-y-1.5 text-sm text-gray-700">
              {(analysis.suggestions || []).map((tip, idx) => (
                <li key={idx}>{tip}</li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}
