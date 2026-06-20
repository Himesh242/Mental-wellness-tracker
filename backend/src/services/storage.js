import { promises as fs } from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const storePath = path.join(__dirname, "../../data/wellness-store.json");
let writeQueue = Promise.resolve();

const defaultStore = {
  profile: {
    displayName: "Student",
    primaryExam: "JEE",
    targetDate: "",
    dailyStudyGoal: 6,
    supportContact: "",
    focusAreas: ["revision", "mock tests", "sleep routine"],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
  logs: [],
  analyses: [],
  chatHistory: []
};

async function ensureStore() {
  await fs.mkdir(path.dirname(storePath), { recursive: true });
  try {
    await fs.access(storePath);
  } catch {
    await fs.writeFile(storePath, JSON.stringify(defaultStore, null, 2));
  }
}

export async function readStore() {
  await ensureStore();
  const raw = await fs.readFile(storePath, "utf8");
  const parsed = JSON.parse(raw || "{}");

  return {
    ...defaultStore,
    ...parsed,
    profile: normalizeProfile(parsed.profile),
    logs: Array.isArray(parsed.logs) ? parsed.logs.map(normalizeLog) : [],
    analyses: Array.isArray(parsed.analyses) ? parsed.analyses : [],
    chatHistory: Array.isArray(parsed.chatHistory) ? parsed.chatHistory : []
  };
}

export async function writeStore(store) {
  await ensureStore();
  const tmpPath = `${storePath}.tmp`;
  await fs.writeFile(tmpPath, JSON.stringify(store, null, 2));
  await fs.rename(tmpPath, storePath);
  return store;
}

export async function updateStore(mutator) {
  const operation = writeQueue.then(async () => {
    const store = await readStore();
    const updated = await mutator(store);
    return writeStore(updated || store);
  });

  writeQueue = operation.catch(() => {});
  return operation;
}

function normalizeProfile(profile = {}) {
  return {
    ...defaultStore.profile,
    ...profile,
    displayName: profile.displayName || profile.name || defaultStore.profile.displayName,
    primaryExam: profile.primaryExam || profile.exam || defaultStore.profile.primaryExam
  };
}

function normalizeLog(log = {}) {
  return {
    ...log,
    moodScore: Number(log.moodScore ?? log.moodLevel ?? 5),
    stressScore: Number(log.stressScore ?? log.stressLevel ?? 5),
    energyScore: Number(log.energyScore ?? log.energyLevel ?? 5),
    mainStressors: Array.isArray(log.mainStressors) ? log.mainStressors : log.triggers || [],
    journalText: log.journalText || log.journal || "",
    gratitudeText: log.gratitudeText || log.gratitude || "",
    createdAt: log.createdAt || new Date().toISOString()
  };
}

export { storePath };
