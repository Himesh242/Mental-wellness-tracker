const HIGH_RISK_PATTERNS = [
  /\bsuicid(e|al)\b/i,
  /\bkill myself\b/i,
  /\bend my life\b/i,
  /\bself[-\s]?harm\b/i,
  /\bhurt myself\b/i,
  /\bcan't go on\b/i,
  /\bno reason to live\b/i,
  /\bwant to die\b/i,
  /\babuse[sd]?\b/i,
  /\bbeing hit\b/i,
  /\bunsafe at home\b/i,
  /\bin danger\b/i,
  /\bcrisis\b/i
];

const MODERATE_RISK_PATTERNS = [
  /\bpanic attack\b/i,
  /\bbreaking down\b/i,
  /\bhopeless\b/i,
  /\boverwhelmed\b/i,
  /\bworthless\b/i,
  /\bunbearable\b/i
];

export function assessSafetyRisk(text = "") {
  const source = String(text);
  const isHighRisk = HIGH_RISK_PATTERNS.some((pattern) => pattern.test(source));
  const isModerateRisk = MODERATE_RISK_PATTERNS.some((pattern) => pattern.test(source));

  if (isHighRisk) {
    return {
      level: "high",
      detected: true,
      message:
        "I am sorry you are dealing with this. Please contact a trusted person immediately and reach local emergency support now. If you are in India, call 112. If you are in another country, call your local emergency number or crisis helpline."
    };
  }

  if (isModerateRisk) {
    return {
      level: "moderate",
      detected: true,
      message:
        "You seem to be under heavy emotional load. Please pause, ground yourself, and consider reaching out to someone you trust today."
    };
  }

  return {
    level: "low",
    detected: false,
    message: ""
  };
}

export function collectTriggerTags(log = {}) {
  const text = `${log.journalText || log.journal || ""} ${(log.mainStressors || log.triggers || []).join(" ")}`.toLowerCase();
  const triggerMap = {
    "Mock test pressure": ["mock", "test", "score", "marks", "rank", "percentile"],
    "Backlog anxiety": ["backlog", "behind", "pending", "syllabus", "unfinished"],
    "Family expectations": ["parents", "family", "expectation", "pressure at home"],
    "Comparison stress": ["compare", "friend", "batchmate", "others", "topper"],
    "Sleep disruption": ["sleep", "tired", "insomnia", "late night", "exhausted"],
    "Exam uncertainty": ["exam", "future", "result", "selection", "failure"],
    "Study burnout": ["burnout", "drained", "can't focus", "fatigue", "boring"]
  };

  return Object.entries(triggerMap)
    .filter(([, keywords]) => keywords.some((keyword) => text.includes(keyword)))
    .map(([label]) => label);
}
