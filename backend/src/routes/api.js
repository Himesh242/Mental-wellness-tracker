import express from "express";
import { randomUUID } from "crypto";
import { readStore, updateStore } from "../services/storage.js";
import { analyzeWellnessLog, chatWithCompanion, isGeminiConfigured } from "../services/aiService.js";
import { buildInsights } from "../services/insightService.js";
import { assessSafetyRisk, collectTriggerTags } from "../utils/safety.js";

const router = express.Router();

router.get("/health", (req, res) => {
  res.json({
    status: "ok",
    service: "FocusWell AI backend",
    timestamp: new Date().toISOString(),
    storage: "json-file",
    ai: {
      provider: "google-genai",
      mode: isGeminiConfigured() ? "gemini" : "fallback-mock",
      warning: isGeminiConfigured()
        ? ""
        : "GEMINI_API_KEY is missing. Backend AI routes are using fallback mock mode."
    }
  });
});

router.get("/profile", async (req, res, next) => {
  try {
    const store = await readStore();
    res.json(store.profile);
  } catch (error) {
    next(error);
  }
});

router.post("/profile", async (req, res, next) => {
  try {
    const profileInput = sanitizeProfile(req.body);
    const updated = await updateStore((store) => {
      store.profile = {
        ...store.profile,
        ...profileInput,
        updatedAt: new Date().toISOString()
      };
      return store;
    });
    res.json(updated.profile);
  } catch (error) {
    next(error);
  }
});

router.get("/logs", async (req, res, next) => {
  try {
    const store = await readStore();
    res.json([...store.logs].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)));
  } catch (error) {
    next(error);
  }
});

router.post("/logs", async (req, res, next) => {
  try {
    const logInput = sanitizeLog(req.body);
    const safety = assessSafetyRisk(`${logInput.journalText} ${(logInput.mainStressors || []).join(" ")}`);
    const created = {
      id: randomUUID(),
      ...logInput,
      detectedStressTriggers: collectTriggerTags(logInput),
      safetyFlag: safety.detected,
      safetyMessage: safety.message,
      updatedAt: new Date().toISOString()
    };

    await updateStore((store) => {
      store.logs.push(created);
      return store;
    });

    res.status(201).json(created);
  } catch (error) {
    next(error);
  }
});

router.post("/ai/analyze-log", async (req, res, next) => {
  try {
    const store = await readStore();
    const requestedLogId = sanitizeText(req.body?.logId, 80);
    const log = requestedLogId
      ? store.logs.find((entry) => entry.id === requestedLogId)
      : [...store.logs].sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt)).at(-1);

    if (!log) {
      return res.status(400).json({ error: "No wellness log found to analyze." });
    }

    const forceRefresh = Boolean(req.body?.force);
    const cachedAnalysis = !forceRefresh ? store.analyses.find((item) => item.logId === log.id) : null;
    if (cachedAnalysis) {
      const { id, logId, createdAt, ...analysisPayload } = cachedAnalysis;
      return res.json({ ...analysisPayload, cached: true });
    }

    const analysis = await analyzeWellnessLog({
      profile: store.profile,
      log,
      recentLogs: store.logs,
      previousAnalyses: store.analyses
    });

    await updateStore((current) => {
      const analysisRecord = {
        id: randomUUID(),
        logId: log.id,
        ...analysis,
        createdAt: new Date().toISOString()
      };

      current.analyses = [...current.analyses.filter((item) => item.logId !== log.id), analysisRecord];
      current.logs = current.logs.map((entry) =>
        entry.id === log.id
          ? {
              ...entry,
              analysisId: analysisRecord.id,
              analyzedAt: analysisRecord.createdAt,
              burnoutRisk: analysis.burnoutRisk
            }
          : entry
      );
      return current;
    });

    res.json(analysis);
  } catch (error) {
    next(error);
  }
});

router.post("/ai/chat", async (req, res, next) => {
  try {
    const message = sanitizeText(req.body?.message, 1200);
    if (!message) {
      return res.status(400).json({ error: "Message is required." });
    }

    const store = await readStore();
    const insights = buildInsights(store);
    const response = await chatWithCompanion({
      profile: store.profile,
      message,
      logs: store.logs,
      insights,
      chatHistory: store.chatHistory,
      analyses: store.analyses
    });

    await updateStore((current) => {
      current.chatHistory.push({
        id: randomUUID(),
        userMessage: message,
        assistantMessage: response.reply,
        safetyFlag: response.safetyFlag,
        safetyMessage: response.safetyMessage,
        createdAt: new Date().toISOString()
      });
      current.chatHistory = current.chatHistory.slice(-60);
      return current;
    });

    res.json(response);
  } catch (error) {
    next(error);
  }
});

router.get("/insights", async (req, res, next) => {
  try {
    const store = await readStore();
    res.json(buildInsights(store));
  } catch (error) {
    next(error);
  }
});

router.get("/export", async (req, res, next) => {
  try {
    const store = await readStore();
    res.setHeader("Content-Type", "application/json");
    res.setHeader("Content-Disposition", `attachment; filename="examsathi-wellness-export.json"`);
    res.json({
      exportedAt: new Date().toISOString(),
      app: "FocusWell AI - Mental Wellness Tracker for Exam Students",
      ...store,
      insights: buildInsights(store)
    });
  } catch (error) {
    next(error);
  }
});

function sanitizeProfile(input = {}) {
  return {
    displayName: sanitizeText(input.displayName ?? input.name ?? "Student", 80) || "Student",
    primaryExam: sanitizeText(input.primaryExam ?? input.exam ?? "JEE", 40) || "JEE",
    targetDate: sanitizeDate(input.targetDate, ""),
    dailyStudyGoal: numeric(input.dailyStudyGoal ?? 6, { min: 1, max: 16, fallback: 6 }),
    supportContact: sanitizeText(input.supportContact, 140),
    focusAreas: sanitizeStringArray(input.focusAreas, 6, 60)
  };
}

function sanitizeLog(input = {}) {
  const journalText = sanitizeText(input.journalText ?? input.journal, 3000);
  if (journalText.length < 3) {
    throw badRequest("journalText must be at least 3 characters.");
  }

  return {
    moodScore: requiredScore(input.moodScore ?? moodToScore(input.mood), "moodScore"),
    stressScore: requiredScore(input.stressScore ?? input.stressLevel, "stressScore"),
    energyScore: requiredScore(input.energyScore ?? input.energyLevel, "energyScore"),
    sleepHours: numeric(input.sleepHours, { min: 0, max: 14, fallback: 7 }),
    examType: sanitizeText(input.examType ?? input.exam, 40) || "General Exam",
    studyHours: numeric(input.studyHours, { min: 0, max: 18, fallback: 0 }),
    mainStressors: sanitizeStringArray(input.mainStressors ?? input.triggers, 10, 80),
    journalText,
    gratitudeText: sanitizeText(input.gratitudeText ?? input.gratitude, 600),
    createdAt: sanitizeDate(input.createdAt, new Date().toISOString())
  };
}

function sanitizeStringArray(value, limit, maxLength) {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => sanitizeText(item, maxLength))
    .filter(Boolean)
    .slice(0, limit);
}

function sanitizeText(value, maxLength) {
  return String(value ?? "")
    .replace(/[<>]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLength);
}

function sanitizeDate(value, fallback) {
  if (!value) return fallback;
  const date = new Date(String(value));
  return Number.isNaN(date.getTime()) ? fallback : date.toISOString();
}

function requiredScore(value, fieldName) {
  if (value === undefined || value === null || value === "") {
    throw badRequest(`${fieldName} is required and must be between 1 and 10.`);
  }
  return numeric(value, { min: 1, max: 10, fallback: null, fieldName });
}

function numeric(value, { min, max, fallback, fieldName }) {
  const number = Number(value);
  if (Number.isNaN(number)) {
    if (fallback === null) throw badRequest(`${fieldName} must be a number.`);
    return fallback;
  }
  return Math.min(max, Math.max(min, number));
}

function moodToScore(mood) {
  const map = {
    joyful: 9,
    calm: 8,
    hopeful: 7,
    neutral: 5,
    tired: 4,
    anxious: 3,
    sad: 2,
    angry: 2
  };
  return map[String(mood || "").toLowerCase()];
}

function badRequest(message) {
  const error = new Error(message);
  error.status = 400;
  return error;
}

export default router;
