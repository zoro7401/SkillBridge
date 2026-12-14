import useProctoring from "../../hooks/useProctoring";

export default function ProctoringDemo() {
  const { videoRef, permissionStatus, faceCount, facePresent, error, start, stop } = useProctoring();

  return (
    <div className="max-w-md bg-bone border border-hairline rounded-xl p-5 space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-base font-medium text-ink">Camera Proctoring Demo</h3>
        <span className="text-xs px-2 py-0.5 rounded bg-surface border border-hairline text-muted">
          {permissionStatus}
        </span>
      </div>

      <video
        ref={videoRef}
        autoPlay
        muted
        playsInline
        className="w-full aspect-video rounded-lg bg-surface object-cover border border-hairline"
      />

      <div className="flex items-center justify-between text-sm">
        <span className="text-charcoal">
          Face present: <strong>{facePresent ? "Yes" : "No"}</strong>
        </span>
        <span className="text-charcoal">
          Face count: <strong>{faceCount}</strong>
        </span>
      </div>

      {error && <p className="text-xs text-pastel-red-ink">{error}</p>}

      <div className="flex gap-2">
        <button
          type="button"
          onClick={start}
          className="px-4 py-2 bg-ink text-ink-contrast rounded-md text-sm hover:bg-ink-hover"
        >
          Start Camera
        </button>
        <button
          type="button"
          onClick={stop}
          className="px-4 py-2 border border-hairline rounded-md text-sm text-charcoal hover:bg-surface"
        >
          Stop
        </button>
      </div>
    </div>
  );
}
