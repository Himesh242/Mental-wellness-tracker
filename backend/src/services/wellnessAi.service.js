import { GoogleGenAI } from "@google/genai";
import { assessSafetyRisk, collectTriggerTags } from "../utils/safety.js";

const model = process.env.GEMINI_MODEL || "gemini-2.0-flash";

const ANALYSIS_SCHEMA = {
  emotionalTone: "",
  stressTriggers: [],
  thinkingPatterns: [],
  burnoutRisk: "low | medium | high",
  confidenceLevel: 0,
  personalizedCopingPlan: [],
  microExercise: {
    title: "",
    duration: "",
    steps: []
  },
  motivationalMessage: "",
  safetyFlag: false,
  safetyMessage: ""
};

const ANALYSIS_SYSTEM_INSTRUCTION = `
You are "FocusWell AI", an empathetic exam wellness companion for Indian students preparing for NEET, JEE, CUET, CAT, GATE, UPSC and board exams.

You must:
- Analyze open-ended journal text and mood logs.
- Identify visible and hidden stress triggers.
- Detect emotional patterns without diagnosing.
- Give hyper-personalized coping strategies based on the student's exact exam pressure.
- Give adaptive mindfulness exercises that fit the student's stress, sleep, energy, and study load.
- Give motivational encouragement in simple student-friendly language.
- Be specific to exam pressure, revision backlog, parental expectations, comparison with peers, burnout, fear of failure, sleep issues, procrastination, and self-doubt.
- Account for Indian student realities: mock tests, ranks, marks, coaching, family pressure, syllabus backlog, boards/entrance overlap, and uncertainty.

Safety rules:
- Avoid medical diagnosis.
- Do not claim to replace a therapist, doctor, counselor, or emergency service.
- Do not give harmful advice.
- If self-harm, suicide, abuse, or crisis language appears, respond calmly and encourage contacting a trusted person and local emergency support immediately.

Output rules:
- Return ONLY valid JSON.
- Use exactly the requested schema and no extra keys.
- burnoutRisk must be exactly "low", "medium", or "high".
- confidenceLevel must be a number from 0 to 100.
- Keep arrays specific, short, and actionable.
- Avoid generic advice like "stay positive" unless attached to a concrete action.
`.trim();

const CHAT_SYSTEM_INSTRUCTION = `
You are FocusWell AI, a supportive digital companion for Indian exam aspirants.

Behavior:
- Be warm, practical, concise, and student-friendly.
- Use the last few mood logs and previous analysis as context.
- Do not over-talk. Keep the reply under 120 words.
- Ask exactly one gentle follow-up question at the end.
- If the student sounds stressed, include one quick coping exercise.
- Do not diagnose, moralize, shame, or give harmful advice.
- Do not claim to replace a therapist, doctor, counselor, or emergency service.
- If self-harm, suicide, abuse, or crisis language appears, encourage contacting a trusted person and local emergency support immediately.
`.trim();

export function isGeminiConfigured() {
  return Boolean(
    process.env.GEMINI_API_KEY &&
      process.env.GEMINI_API_KEY !== "your_api_key_here" &&
      process.env.GEMINI_API_KEY !== "your_google_api_key_here"
  );
}

function getClient() {
  if (!isGeminiConfigured()) return null;
  return new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
}

export async function analyzeWellnessLog({ profile, log, recentLogs = [], previousAnalyses = [] }) {
  const safety = assessSafetyRisk(`${log.journalText || ""} ${(log.mainStressors || []).join(" ")}`);
  const fallback = buildLocalRuleBasedAnalysis(log, safety);

  if (safety.level === "high") {
    return applySafety(fallback, safety);
  }

  const client = getClient();
  if (!client) return fallback;

  const prompt = buildAnalysisPrompt({ profile, log, recentLogs, previousAnalyses, safety });

  try {
    const response = await client.models.generateContent({
      model,
      contents: prompt,
      config: {
        systemInstruction: ANALYSIS_SYSTEM_INSTRUCTION,
        responseMimeType: "application/json",
        temperature: 0.35
      }
    });
    const parsed = parseJsonBlock(extractText(response));
    return normalizeAnalysis(parsed, fallback, safety);
  } catch {
    return fallback;
  }
}

export async function chatWithCompanion({ profile, message, logs = [], insights, chatHistory = [], analyses = [] }) {
  const safety = assessSafetyRisk(message);

  if (safety.level === "high") {
    return {
      reply:
        "I am really glad you told me. Please contact a trusted person right now and reach local emergency support immediately. If you are in India, call 112. Can you move near someone safe while you get help?",
      safetyFlag: true,
      safetyMessage: safety.message
    };
  }

  const client = getClient();
  if (!client) {
    return buildLocalChatReply({ message, logs, safety });
  }

  const prompt = buildChatPrompt({ profile, message, logs, insights, chatHistory, analyses, safety });

  try {
    const response = await client.models.generateContent({
      model,
      contents: prompt,
      config: {
        systemInstruction: CHAT_SYSTEM_INSTRUCTION,
        temperature: 0.55
      }
    });
    return {
      reply: ensureGentleQuestion(sanitizeText(extractText(response), 900)),
      safetyFlag: safety.detected,
      safetyMessage: safety.message
    };
  } catch {
    return buildLocalChatReply({ message, logs, safety });
  }
}

function buildAnalysisPrompt({ profile, log, recentLogs, previousAnalyses, safety }) {
  return `
Return JSON using exactly this schema:
${JSON.stringify(ANALYSIS_SCHEMA, null, 2)}

Student profile:
${JSON.stringify(profile)}

Recent mood logs:
${JSON.stringify(recentLogs.slice(-7))}

Previous analyses:
${JSON.stringify(previousAnalyses.slice(-3))}

Latest log to analyze:
${JSON.stringify(log)}

Local safety precheck:
${JSON.stringify(safety)}
`;
}

function buildChatPrompt({ profile, message, logs, insights, chatHistory, analyses, safety }) {
  return `
Student profile:
${JSON.stringify(profile)}

Recent logs:
${JSON.stringify(logs.slice(-5))}

Previous analyses:
${JSON.stringify(analyses.slice(-3))}

Insights:
${JSON.stringify(insights)}

Recent chat history:
${JSON.stringify(chatHistory.slice(-8))}

Local safety precheck:
${JSON.stringify(safety)}

Student message:
${message}
`;
}

function buildLocalRuleBasedAnalysis(log, safety) {
  const keywordSignals = detectKeywordSignals(log);
  const stressScore = Number(log.stressScore || 0);
  const moodScore = Number(log.moodScore || 5);
  const energyScore = Number(log.energyScore || 5);
  const sleepHours = Number(log.sleepHours || 7);
  const lowSleep = sleepHours < 6;
  const highStress = stressScore >= 8;
  const lowEnergy = energyScore <= 4;
  const burnoutRisk = highStress && (lowEnergy || lowSleep || keywordSignals.has("burnout")) ? "high" : stressScore >= 6 || lowEnergy || lowSleep ? "medium" : "low";
  const stressTriggers = buildFallbackTriggers(log, keywordSignals);

  return applySafety(
    {
      emotionalTone: inferEmotionalTone({ moodScore, stressScore, energyScore, keywordSignals }),
      stressTriggers,
      thinkingPatterns: buildThinkingPatterns(log, keywordSignals),
      burnoutRisk,
      confidenceLevel: confidenceFromScores({ moodScore, stressScore, energyScore, burnoutRisk }),
      personalizedCopingPlan: buildCopingPlan({ log, keywordSignals, stressTriggers, burnoutRisk }),
      microExercise: buildMicroExercise({ stressScore, lowSleep, keywordSignals }),
      motivationalMessage: buildMotivationalMessage(log, keywordSignals),
      safetyFlag: false,
      safetyMessage: ""
    },
    safety
  );
}

function detectKeywordSignals(log) {
  const text = `${log.journalText || ""} ${(log.mainStressors || []).join(" ")}`.toLowerCase();
  const signals = new Set();
  const keywordMap = {
    fear: ["fear", "scared", "afraid", "worried", "anxious"],
    tired: ["tired", "exhausted", "drained", "fatigue"],
    burnout: ["burnout", "burnt out", "can't study", "cannot study", "done with this"],
    backlog: ["backlog", "pending", "behind", "syllabus", "unfinished"],
    parents: ["parents", "family", "mom", "dad", "expectation"],
    sleep: ["sleep", "insomnia", "late night", "woke up", "restless"],
    comparison: ["comparison", "compare", "friends", "peers", "topper", "rank"],
    failure: ["failure", "fail", "failed", "marks", "score", "selection"],
    panic: ["panic", "panic attack", "breathless", "racing heart"],
    lonely: ["lonely", "alone", "isolated", "no one understands"],
    procrastination: ["procrastinate", "delay", "scrolling", "wasted time", "avoid"]
  };

  Object.entries(keywordMap).forEach(([signal, keywords]) => {
    if (keywords.some((keyword) => text.includes(keyword))) signals.add(signal);
  });

  return signals;
}

function buildFallbackTriggers(log, signals) {
  const triggers = new Set([...(log.mainStressors || []), ...collectTriggerTags(log)]);

  const signalLabels = {
    fear: "Fear of failure",
    tired: "Low energy and fatigue",
    burnout: "Burnout signs",
    backlog: "Revision backlog",
    parents: "Parental or family expectations",
    sleep: "Sleep disruption",
    comparison: "Comparison with peers",
    failure: "Mock score or result anxiety",
    panic: "Panic-like stress spike",
    lonely: "Feeling unsupported or lonely",
    procrastination: "Procrastination guilt"
  };

  signals.forEach((signal) => triggers.add(signalLabels[signal]));
  if (!triggers.size) triggers.add("General exam preparation pressure");

  return [...triggers].filter(Boolean).slice(0, 8);
}

function buildThinkingPatterns(log, signals) {
  const text = String(log.journalText || "").toLowerCase();
  const patterns = new Set();

  if (/\balways\b|\bnever\b|\beverything\b|\bnothing\b/.test(text)) patterns.add("all-or-nothing thinking");
  if (signals.has("failure")) patterns.add("catastrophizing about exam outcome");
  if (signals.has("comparison")) patterns.add("comparison-based self-doubt");
  if (signals.has("backlog")) patterns.add("backlog overwhelm");
  if (signals.has("procrastination")) patterns.add("avoidance followed by guilt");
  if (signals.has("parents")) patterns.add("pressure to meet expectations");
  if (!patterns.size) patterns.add("exam-pressure rumination");

  return [...patterns].slice(0, 6);
}

function buildCopingPlan({ log, keywordSignals, stressTriggers, burnoutRisk }) {
  const plan = [];

  if (keywordSignals.has("backlog")) {
    plan.push("Write only the next 3 backlog topics, then start the smallest one for 25 minutes.");
  }
  if (keywordSignals.has("parents")) {
    plan.push("Prepare a 2-line update for family: what you studied today and what you will do tomorrow.");
  }
  if (keywordSignals.has("comparison")) {
    plan.push("Mute rank comparison for today and review your last mock by chapter mistakes only.");
  }
  if (keywordSignals.has("sleep") || Number(log.sleepHours || 7) < 6) {
    plan.push("Set a hard study shutdown time tonight and keep the last 20 minutes screen-light.");
  }
  if (keywordSignals.has("panic")) {
    plan.push("Do a 90-second grounding pause before opening books: feet on floor, slow exhale, name five objects.");
  }
  if (keywordSignals.has("procrastination")) {
    plan.push("Use a 10-minute starter rule: open the exact page, solve one question, then decide the next step.");
  }
  if (burnoutRisk === "high") {
    plan.push("Replace one heavy study block with light revision plus recovery; forcing more may reduce retention.");
  }

  plan.push(`For ${log.examType || "your exam"}, choose one measurable win for the next session instead of fixing the whole day.`);
  plan.push(`Treat "${stressTriggers[0] || "exam pressure"}" as the main pressure point today and plan around it.`);

  return [...new Set(plan)].slice(0, 6);
}

function buildMicroExercise({ stressScore, lowSleep, keywordSignals }) {
  if (keywordSignals.has("panic") || stressScore >= 8) {
    return {
      title: "90-Second Grounding Reset",
      duration: "90 seconds",
      steps: [
        "Place both feet flat on the floor.",
        "Exhale slowly for longer than you inhale.",
        "Name 5 things you can see.",
        "Relax your shoulders and unclench your jaw.",
        "Pick one tiny next action before returning to study."
      ]
    };
  }

  if (lowSleep || keywordSignals.has("tired")) {
    return {
      title: "Low-Energy Study Reset",
      duration: "4 minutes",
      steps: [
        "Close your eyes for 30 seconds and breathe normally.",
        "Drink water.",
        "Stretch your neck and wrists.",
        "Choose a light revision task instead of a hard new topic."
      ]
    };
  }

  return {
    title: "Box Breathing Before Study",
    duration: "3 minutes",
    steps: [
      "Inhale for 4 counts.",
      "Hold for 4 counts.",
      "Exhale for 4 counts.",
      "Hold for 4 counts.",
      "Repeat six rounds, then start one focused question or paragraph."
    ]
  };
}

function buildMotivationalMessage(log, signals) {
  if (signals.has("backlog")) {
    return "Backlog feels huge because you are looking at the whole mountain. Today only needs one clear foothold.";
  }
  if (signals.has("comparison")) {
    return "Someone else's rank is not your study plan. Your next correction matters more than their current score.";
  }
  if (signals.has("failure")) {
    return "A low score is feedback, not a final verdict. Use it to choose the next chapter to repair.";
  }
  return `Your ${log.examType || "exam"} prep does not need perfection today. One honest check-in and one focused block are real progress.`;
}

function inferEmotionalTone({ moodScore, stressScore, energyScore, keywordSignals }) {
  if (keywordSignals.has("panic")) return "panicked and overloaded";
  if (keywordSignals.has("lonely")) return "lonely and under-supported";
  if (stressScore >= 8 && energyScore <= 4) return "overwhelmed and depleted";
  if (stressScore >= 7) return "pressured and anxious";
  if (moodScore >= 7 && energyScore >= 6) return "steady and capable";
  if (energyScore <= 4) return "tired and low on bandwidth";
  return "mixed but manageable";
}

function confidenceFromScores({ moodScore, stressScore, energyScore, burnoutRisk }) {
  const penalty = burnoutRisk === "high" ? 12 : burnoutRisk === "medium" ? 6 : 0;
  return clamp(50 + moodScore * 3 + energyScore * 2 - stressScore * 4 - penalty, 10, 92, 55);
}

function buildLocalChatReply({ message, logs, safety }) {
  const signals = detectKeywordSignals({ journalText: message, mainStressors: [] });
  const latestLog = logs.at(-1);
  const exam = latestLog?.examType || "your exam";
  const exercise = signals.has("panic")
    ? "Try this now: exhale slowly, name five things you see, then solve just one easy question."
    : "Try a quick reset: six slow breaths, then a 15-minute block with one exact target.";

  const focus = signals.has("backlog")
    ? "For backlog, list three topics and start the smallest one."
    : signals.has("comparison")
      ? "For comparison stress, review your own last mistake sheet instead of ranks."
      : signals.has("sleep")
        ? "If sleep is low, choose light revision over a heavy new topic."
        : `For ${exam}, make the next hour small and measurable.`;

  return {
    reply: `${exercise} ${focus} What feels most doable right now: revision, questions, or rest?`,
    safetyFlag: safety.detected,
    safetyMessage: safety.message
  };
}

function normalizeAnalysis(parsed, fallback, safety) {
  if (!parsed || typeof parsed !== "object") return fallback;

  const burnoutRisk = ["low", "medium", "high"].includes(String(parsed.burnoutRisk).toLowerCase())
    ? String(parsed.burnoutRisk).toLowerCase()
    : fallback.burnoutRisk;

  return applySafety(
    {
      emotionalTone: sanitizeOneLine(parsed.emotionalTone) || fallback.emotionalTone,
      stressTriggers: normalizeStringArray(parsed.stressTriggers, fallback.stressTriggers, 8),
      thinkingPatterns: normalizeStringArray(parsed.thinkingPatterns, fallback.thinkingPatterns, 6),
      burnoutRisk,
      confidenceLevel: clamp(Number(parsed.confidenceLevel), 0, 100, fallback.confidenceLevel),
      personalizedCopingPlan: normalizeStringArray(
        parsed.personalizedCopingPlan,
        fallback.personalizedCopingPlan,
        6
      ),
      microExercise: {
        title: sanitizeOneLine(parsed.microExercise?.title) || fallback.microExercise.title,
        duration: sanitizeOneLine(parsed.microExercise?.duration) || fallback.microExercise.duration,
        steps: normalizeStringArray(parsed.microExercise?.steps, fallback.microExercise.steps, 6)
      },
      motivationalMessage: sanitizeText(parsed.motivationalMessage, 360) || fallback.motivationalMessage,
      safetyFlag: false,
      safetyMessage: ""
    },
    safety
  );
}

function applySafety(analysis, safety) {
  if (!safety.detected) {
    return { ...analysis, safetyFlag: false, safetyMessage: "" };
  }

  return {
    ...analysis,
    burnoutRisk: safety.level === "high" ? "high" : analysis.burnoutRisk,
    safetyFlag: true,
    safetyMessage: safety.message
  };
}

function parseJsonBlock(text) {
  try {
    return JSON.parse(text);
  } catch {
    const match = String(text).match(/\{[\s\S]*\}/);
    if (!match) return null;
    try {
      return JSON.parse(match[0]);
    } catch {
      return null;
    }
  }
}

function extractText(response) {
  if (!response) return "";
  if (typeof response.text === "string") return response.text;
  if (typeof response.text === "function") return response.text();
  return JSON.stringify(response);
}

function ensureGentleQuestion(reply) {
  const trimmed = reply.trim();
  if (trimmed.endsWith("?")) return trimmed;
  return `${trimmed} What feels like the smallest next step you can take right now?`;
}

function normalizeStringArray(value, fallback = [], limit = 6) {
  const items = Array.isArray(value) ? value : [];
  const clean = items.map((item) => sanitizeOneLine(item)).filter(Boolean).slice(0, limit);
  return clean.length ? clean : fallback.slice(0, limit);
}

function sanitizeOneLine(value) {
  return sanitizeText(value, 180).replace(/\s+/g, " ").trim();
}

function sanitizeText(value, maxLength = 900) {
  return String(value || "")
    .replace(/[<>]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLength);
}

function clamp(value, min, max, fallback = min) {
  if (Number.isNaN(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}
