import { useCallback, useEffect, useRef, useState } from "react";
import { FaceLandmarker, FilesetResolver } from "@mediapipe/tasks-vision";

const WASM_URL = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.0.1/wasm";
const MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task";
const CHECK_INTERVAL_MS = 400;

export function useProctoring() {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const landmarkerRef = useRef(null);
  const rafRef = useRef(null);
  const activeRef = useRef(false);
  const sessionRef = useRef(0);

  const [permissionStatus, setPermissionStatus] = useState("idle"); // idle | requesting | granted | denied
  const [monitoringReady, setMonitoringReady] = useState(false);
  const [faceCount, setFaceCount] = useState(0);
  const [facePresent, setFacePresent] = useState(false);
  const [error, setError] = useState("");

  const setVideoElement = useCallback((element) => {
    videoRef.current = element;
    if (element && streamRef.current && element.srcObject !== streamRef.current) {
      element.srcObject = streamRef.current;
      element.play().catch((error) => console.error("Could not resume camera preview:", error));
    }
  }, []);

  const stop = useCallback(() => {
    sessionRef.current += 1;
    activeRef.current = false;
    setMonitoringReady(false);
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    landmarkerRef.current?.close?.();
    landmarkerRef.current = null;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setFaceCount(0);
    setFacePresent(false);
  }, []);

  const start = useCallback(async () => {
    if (activeRef.current) return true;
    const sessionId = ++sessionRef.current;
    setError("");
    setPermissionStatus("requesting");

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });

      if (sessionId !== sessionRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return false;
      }
      streamRef.current = stream;
      setPermissionStatus("granted");

      const videoTrack = stream.getVideoTracks()[0];
      if (videoTrack) {
        videoTrack.onended = () => {
          if (sessionId !== sessionRef.current) return;
          setMonitoringReady(false);
          setPermissionStatus("lost");
          setError("Camera stream lost or unplugged. Please reconnect your camera.");
          setFacePresent(false);
          setFaceCount(0);
        };
      }

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }

      const vision = await FilesetResolver.forVisionTasks(WASM_URL);
      if (sessionId !== sessionRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return false;
      }
      const landmarker = await FaceLandmarker.createFromOptions(vision, {
        baseOptions: { modelAssetPath: MODEL_URL },
        runningMode: "VIDEO",
        numFaces: 3,
      });
      if (sessionId !== sessionRef.current) {
        landmarker.close?.();
        stream.getTracks().forEach((track) => track.stop());
        return false;
      }
      landmarkerRef.current = landmarker;

      activeRef.current = true;
      setMonitoringReady(true);
      let lastChecked = 0;

      const detect = (now) => {
        if (!activeRef.current) return;
        if (
          now - lastChecked >= CHECK_INTERVAL_MS &&
          landmarkerRef.current &&
          videoRef.current &&
          videoRef.current.readyState >= 2
        ) {
          lastChecked = now;
          const result = landmarkerRef.current.detectForVideo(videoRef.current, now);
          const count = result?.faceLandmarks?.length ?? 0;
          setFaceCount(count);
          setFacePresent(count > 0);
        }
        rafRef.current = requestAnimationFrame(detect);
      };

      rafRef.current = requestAnimationFrame(detect);
      return true;
    } catch (err) {
      if (sessionId !== sessionRef.current) return false;
      setMonitoringReady(false);
      setPermissionStatus("denied");
      setError(err?.message || "Camera permission denied or unavailable.");
      stop();
      return false;
    }
  }, [stop]);

  useEffect(() => {
    return () => {
      stop();
    };
  }, [stop]);

  return {
    videoRef: setVideoElement,
    permissionStatus,
    monitoringReady,
    faceCount,
    facePresent,
    error,
    start,
    stop,
  };
}

export default useProctoring;
