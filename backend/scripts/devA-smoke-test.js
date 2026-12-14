import express from "express";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";

// Smoke test for Dev A routes: /api/resume, /api/interview, /api/skills
// Runs against an in-process Express app with the real routers.
import resumeRoutes from "../src/routes/resumeRoutes.js";
import interviewRoutes from "../src/routes/interviewRoutes.js";
import skillsRoutes from "../src/routes/skillsRoutes.js";

const app = express();
app.use(express.json());
app.use("/api/resume", resumeRoutes);
app.use("/api/interview", interviewRoutes);
app.use("/api/skills", skillsRoutes);

const server = app.listen(0);
const { port } = server.address();
const BASE = `http://127.0.0.1:${port}/api`;

const results = [];
async function test(name, fn) {
  try {
    await fn();
    results.push({ name, status: "PASS" });
    console.log(`PASS: ${name}`);
  } catch (err) {
    results.push({ name, status: "FAIL", error: err.message });
    console.error(`FAIL: ${name} -> ${err.message}`);
  }
}

// Generate sample files in temp dir
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "deva-smoke-"));
const txtFile = path.join(tmpDir, "sample.txt");
fs.writeFileSync(txtFile, "hello world");

await test("AUTH: GET /api/resume/list without cookie -> 401", async () => {
  const res = await fetch(`${BASE}/resume/list`);
  assert.equal(res.status, 401);
});

await test("AUTH: POST /api/resume/upload without cookie -> 401", async () => {
  const res = await fetch(`${BASE}/resume/upload`, { method: "POST" });
  assert.equal(res.status, 401);
});

await test("AUTH: POST /api/resume/analyze without cookie -> 401", async () => {
  const res = await fetch(`${BASE}/resume/analyze`, { method: "POST" });
  assert.equal(res.status, 401);
});

await test("AUTH: GET /api/skills/trending without cookie -> 401", async () => {
  const res = await fetch(`${BASE}/skills/trending`);
  assert.equal(res.status, 401);
});

await test("AUTH: POST /api/interview/start without cookie -> 401", async () => {
  const res = await fetch(`${BASE}/interview/start`, { method: "POST" });
  assert.equal(res.status, 401);
});

await test("AUTH: GET /api/interview/active without cookie -> 401", async () => {
  const res = await fetch(`${BASE}/interview/active`);
  assert.equal(res.status, 401);
});

await test("AUTH: GET /api/interview/history without cookie -> 401", async () => {
  const res = await fetch(`${BASE}/interview/history`);
  assert.equal(res.status, 401);
});

await test("AUTH: POST /api/interview/123/answer without cookie -> 401", async () => {
  const res = await fetch(`${BASE}/interview/123/answer`, { method: "POST" });
  assert.equal(res.status, 401);
});

await test("AUTH: POST /api/interview/123/finish without cookie -> 401", async () => {
  const res = await fetch(`${BASE}/interview/123/finish`, { method: "POST" });
  assert.equal(res.status, 401);
});

await test("AUTH: POST /api/interview/123/score without cookie -> 401", async () => {
  const res = await fetch(`${BASE}/interview/123/score`, { method: "POST" });
  assert.equal(res.status, 401);
});

await test("AUTH: GET /api/interview/123 without cookie -> 401", async () => {
  const res = await fetch(`${BASE}/interview/123`);
  assert.equal(res.status, 401);
});

server.close();
fs.rmSync(tmpDir, { recursive: true, force: true });

const passed = results.filter((r) => r.status === "PASS").length;
const failed = results.filter((r) => r.status === "FAIL").length;
console.log(`\nSummary: ${passed} PASS, ${failed} FAIL`);
if (failed > 0) process.exit(1);
