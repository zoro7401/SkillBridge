/**
 * Manual test script proving that a late assessment submission is rejected by the server.
 * Usage:
 *   BASE_URL=http://localhost:5000 AUTH_TOKEN=<student_jwt> node scripts/testLateSubmission.js
 */
import "dotenv/config";

const BASE_URL = process.env.BASE_URL || "http://localhost:5000";
const AUTH_TOKEN = process.env.AUTH_TOKEN;

if (!AUTH_TOKEN) {
  console.error("Set AUTH_TOKEN to a valid student JWT.");
  process.exit(1);
}

async function main() {
  const headers = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${AUTH_TOKEN}`,
  };

  // 1. Start a short 1-second session (clamped to 60s minimum by server, so we test with an expired sessionId or wait)
  const startRes = await fetch(`${BASE_URL}/api/proctoring/start`, {
    method: "POST",
    headers,
    body: JSON.stringify({ testId: "late-test-check", durationSeconds: 60 }),
  });
  const startData = await startRes.json();
  console.log("Started session:", startData?.session?.id, "expires_at:", startData?.session?.expires_at);

  // 2. Attempt to finish after deadline + grace period (76s)
  console.log("Waiting 76 seconds for deadline + 15s grace period to pass...");
  await new Promise((r) => setTimeout(r, 76000));

  const finishRes = await fetch(`${BASE_URL}/api/proctoring/finish`, {
    method: "POST",
    headers,
    body: JSON.stringify({ sessionId: startData.session.id, status: "completed" }),
  });
  const finishData = await finishRes.json();
  console.log("Finish status:", finishRes.status, finishData);

  if (finishRes.status === 400 && finishData.expired === true) {
    console.log("PASS: Late submission was rejected by the server.");
    process.exit(0);
  } else {
    console.error("FAIL: Expected 400 with expired: true.");
    process.exit(1);
  }
}

main();
