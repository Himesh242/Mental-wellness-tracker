import { collectTriggerTags } from "../utils/safety.js";

export function buildInsights(store) {
  const logs = [...store.logs].sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
  const analyses = Array.isArray(store.analyses) ? store.analyses : [];
  const recentLogs = logs.slice(-14);

  const averageMood = average(logs, "moodScore");
  const averageStress = average(logs, "stressScore");
  const averageEnergy = average(logs, "energyScore");
  const commonTriggers = countTriggers(logs);
  const burnoutRiskDistribution = buildBurnoutDistribution(logs, analyses);
  const bestDay = pickDay(logs, "best");
  const mostDifficultDay = pickDay(logs, "difficult");

  return {
    totalLogs: logs.length,
    averageMood,
    averageStress,
    averageEnergy,
    moodTrend: trend(recentLogs, "moodScore"),
    stressTrend: trend(recentLogs, "stressScore"),
    commonTriggers,
    burnoutRiskDistribution,
    bestDay,
    mostDifficultDay,
    recommendationSummary: buildRecommendationSummary({
      logs,
      averageMood,
      averageStress,
      averageEnergy,
      commonTriggers,
      burnoutRiskDistribution
    })
  };
}

function average(logs, key) {
  if (!logs.length) return 0;
  const value = logs.reduce((sum, log) => sum + Number(log[key] || 0), 0) / logs.length;
  return Number(value.toFixed(1));
}

function trend(logs, key) {
  return logs.map((log) => ({
    date: String(log.createdAt).slice(0, 10),
    value: Number(log[key] || 0),
    logId: log.id
  }));
}

function countTriggers(logs) {
  const counts = {};

  logs.forEach((log) => {
    const triggers = new Set([...(log.mainStressors || []), ...collectTriggerTags(log)]);
    triggers.forEach((trigger) => {
      const clean = String(trigger).trim();
      if (clean) counts[clean] = (counts[clean] || 0) + 1;
    });
  });

  return Object.entries(counts)
    .map(([trigger, count]) => ({ trigger, count }))
    .sort((a, b) => b.count - a.count || a.trigger.localeCompare(b.trigger))
    .slice(0, 10);
}

function buildBurnoutDistribution(logs, analyses) {
  const distribution = { low: 0, medium: 0, high: 0 };

  logs.forEach((log) => {
    const analysis = analyses.find((item) => item.logId === log.id);
    const risk = analysis?.burnoutRisk || deriveBurnoutRisk(log);
    distribution[risk] += 1;
  });

  return distribution;
}

function deriveBurnoutRisk(log) {
  const highStress = Number(log.stressScore || 0) >= 8;
  const lowEnergy = Number(log.energyScore || 0) <= 4;
  const lowSleep = Number(log.sleepHours || 7) < 6;

  if (highStress && (lowEnergy || lowSleep)) return "high";
  if (highStress || lowEnergy || lowSleep) return "medium";
  return "low";
}

function pickDay(logs, type) {
  if (!logs.length) return null;

  const scored = logs.map((log) => ({
    log,
    score: Number(log.moodScore || 0) + Number(log.energyScore || 0) - Number(log.stressScore || 0)
  }));

  const selected =
    type === "best"
      ? scored.sort((a, b) => b.score - a.score)[0]
      : scored.sort((a, b) => a.score - b.score)[0];

  return {
    date: String(selected.log.createdAt).slice(0, 10),
    moodScore: selected.log.moodScore,
    stressScore: selected.log.stressScore,
    energyScore: selected.log.energyScore,
    mainStressors: selected.log.mainStressors,
    journalPreview: String(selected.log.journalText || "").slice(0, 160)
  };
}

function buildRecommendationSummary({ logs, averageMood, averageStress, averageEnergy, commonTriggers, burnoutRiskDistribution }) {
  if (!logs.length) {
    return "Start with one check-in today so FocusWell AI can build a useful emotional baseline.";
  }

  if (burnoutRiskDistribution.high > 0 || averageStress >= 7.5) {
    return "Stress is running high. Keep study blocks shorter, add recovery breaks, and contact a trusted person if the pressure feels unsafe or unmanageable.";
  }

  if (averageEnergy <= 4.5) {
    return "Energy is trending low. Prioritize sleep consistency, lighter revision blocks, and one non-study reset each day.";
  }

  if (commonTriggers[0]) {
    return `Your most common trigger is ${commonTriggers[0].trigger}. Plan the next study day around that pressure point instead of treating all stress as the same.`;
  }

  if (averageMood >= 7 && averageStress <= 5) {
    return "Your recent balance looks steady. Keep logging and protect the routines that are working.";
  }

  return "Your logs show mixed pressure. Use one focused task, one recovery action, and one honest journal note each day.";
}
