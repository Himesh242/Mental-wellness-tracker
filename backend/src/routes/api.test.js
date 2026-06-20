import test from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import httpMocks from "node-mocks-http";
import app from "../app.js";
import { readStore, writeStore } from "../services/storage.js";

const cleanStore = {
  profile: {
    displayName: "Student",
    primaryExam: "JEE",
    targetDate: "",
    dailyStudyGoal: 6,
    supportContact: "",
    focusAreas: ["revision", "mock tests", "sleep routine"],
    createdAt: "2026-06-20T00:00:00.000Z",
    updatedAt: "2026-06-20T00:00:00.000Z"
  },
  logs: [],
  analyses: [],
  chatHistory: []
};

test.beforeEach(async () => {
  await writeStore(cleanStore);
});

test.after(async () => {
  await writeStore(cleanStore);
});

test("GET /api/health returns service status", async () => {
  const response = await invokeApp("GET", "/api/health");

  assert.equal(response.statusCode, 200);
  assert.equal(response.body.status, "ok");
  assert.equal(response.body.storage, "json-file");
  assert.equal(response.body.ai.provider, "google-genai");
});

test("POST /api/logs validates and stores a wellness log", async () => {
  const payload = {
    moodScore: 6,
    stressScore: 7,
    energyScore: 5,
    sleepHours: 6,
    examType: "NEET",
    studyHours: 5,
    mainStressors: ["Mock test score"],
    journalText: "My mock score was lower than expected, but I reviewed the mistakes calmly.",
    gratitudeText: "I finished biology revision."
  };

  const response = await invokeApp("POST", "/api/logs", payload);
  const store = await readStore();

  assert.equal(response.statusCode, 201);
  assert.equal(response.body.examType, "NEET");
  assert.equal(response.body.journalText, payload.journalText);
  assert.equal(store.logs.length, 1);
  assert.equal(store.logs[0].mainStressors[0], "Mock test score");
});

test("GET /api/insights summarizes stored logs", async () => {
  const created = await invokeApp("POST", "/api/logs", {
      moodScore: 4,
      stressScore: 8,
      energyScore: 4,
      sleepHours: 5,
      examType: "JEE",
      studyHours: 8,
      mainStressors: ["Backlog"],
      journalText: "Backlog felt heavy today, but I completed one small revision block.",
      gratitudeText: "I started again."
    });
  assert.equal(created.statusCode, 201);

  const response = await invokeApp("GET", "/api/insights");

  assert.equal(response.statusCode, 200);
  assert.equal(response.body.totalLogs, 1);
  assert.equal(response.body.averageMood, 4);
  assert.equal(response.body.averageStress, 8);
  assert.ok(response.body.commonTriggers.some((item) => item.trigger === "Backlog"));
});

function invokeApp(method, url, body) {
  return new Promise((resolve, reject) => {
    const req = httpMocks.createRequest({
      method,
      url,
      headers: {
        "content-type": "application/json",
        origin: "http://localhost:5173"
      },
      body
    });
    const res = httpMocks.createResponse({
      eventEmitter: EventEmitter
    });

    res.on("end", () => {
      const data = res._getData();
      resolve({
        statusCode: res.statusCode,
        body: typeof data === "string" ? JSON.parse(data || "{}") : data
      });
    });
    res.on("error", reject);
    app.handle(req, res, reject);
  });
}
