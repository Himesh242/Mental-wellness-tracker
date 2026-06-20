import { useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertCircle,
  Brain,
  CalendarDays,
  CheckCircle2,
  Download,
  HeartPulse,
  Loader2,
  MessageCircle,
  Moon,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Target,
  Zap
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis
} from "recharts";
import { api } from "./lib/api";

const moods = [
  { id: "joyful", label: "Joyful", score: 9, color: "#16a34a" },
  { id: "calm", label: "Calm", score: 8, color: "#0d9488" },
  { id: "hopeful", label: "Hopeful", score: 7, color: "#2563eb" },
  { id: "neutral", label: "Neutral", score: 5, color: "#64748b" },
  { id: "tired", label: "Tired", score: 4, color: "#a16207" },
  { id: "anxious", label: "Anxious", score: 3, color: "#dc2626" },
  { id: "sad", label: "Sad", score: 2, color: "#7c3aed" },
  { id: "angry", label: "Angry", score: 2, color: "#be123c" }
];

const triggerOptions = [
  "Mock test score",
  "Backlog",
  "Family expectations",
  "Peer comparison",
  "Sleep disruption",
  "Syllabus pressure",
  "Concentration",
  "Result fear"
];

const defaultLog = {
  moodLabel: "",
  moodScore: null,
  stressScore: null,
  energyScore: null,
  sleepHours: 7,
  examType: "JEE",
  studyHours: 4,
  mainStressors: [],
  gratitudeText: "",
  journalText: ""
};

function App() {
  const [profile, setProfile] = useState(null);
  const [logs, setLogs] = useState([]);
  const [insights, setInsights] = useState(null);
  const [activeLog, setActiveLog] = useState(defaultLog);
  const [analysis, setAnalysis] = useState(null);
  const [latestAnalyzedLog, setLatestAnalyzedLog] = useState(null);
  const [chatMessages, setChatMessages] = useState([
    {
      role: "assistant",
      content: "Tell me what feels heavy today. I will help you turn it into one manageable next step."
    }
  ]);
  const [chatInput, setChatInput] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [chatLoading, setChatLoading] = useState(false);
  const [error, setError] = useState("");
  const [validationErrors, setValidationErrors] = useState({});
  const [analysisError, setAnalysisError] = useState("");
  const [savedLogForRetry, setSavedLogForRetry] = useState(null);
  const [toast, setToast] = useState("");

  useEffect(() => {
    refreshAll();
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timeout = window.setTimeout(() => setToast(""), 3200);
    return () => window.clearTimeout(timeout);
  }, [toast]);

  const latestAnalysis = analysis;
  const highRisk =
    latestAnalysis?.safetyFlag ||
    logs.some((log) => log.safetyFlag);

  async function refreshAll() {
    try {
      setLoading(true);
      const [profileData, logsData, insightsData] = await Promise.all([
        api.getProfile(),
        api.getLogs(),
        api.getInsights()
      ]);
      setProfile(profileData);
      setLogs(logsData);
      setInsights(insightsData);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function refreshDashboard() {
    const [logsData, insightsData] = await Promise.all([api.getLogs(), api.getInsights()]);
    setLogs(logsData);
    setInsights(insightsData);
  }

  async function handleProfileSubmit(event) {
    event.preventDefault();
    try {
      const saved = await api.saveProfile(profile);
      setProfile(saved);
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleLogSubmit(event) {
    event.preventDefault();
    const nextErrors = validateCheckIn(activeLog);
    setValidationErrors(nextErrors);
    if (Object.keys(nextErrors).length) {
      setError("A few details need attention before I can understand your day.");
      return;
    }

    setError("");
    setAnalysisError("");
    setSaving(true);
    setAnalysis(null);
    try {
      const created = await api.createLog(toBackendLog(activeLog));
      setSavedLogForRetry(created);
      setLatestAnalyzedLog(created);
      await analyzeSavedLog(created.id);
      setActiveLog(defaultLog);
      setSavedLogForRetry(null);
      await refreshDashboard();
      setToast("Check-in saved. Your AI wellness insight is ready.");
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function analyzeSavedLog(logId) {
    try {
      const analyzed = await api.analyzeLog(logId);
      setAnalysis(analyzed);
      setAnalysisError("");
      return analyzed;
    } catch (err) {
      setAnalysisError("I saved your check-in, but could not complete the AI reflection.");
      throw err;
    }
  }

  async function handleAnalysisRetry() {
    if (!savedLogForRetry?.id) return;
    setSaving(true);
    setError("");
    try {
      await analyzeSavedLog(savedLogForRetry.id);
      setActiveLog(defaultLog);
      setSavedLogForRetry(null);
      await refreshDashboard();
      setToast("AI wellness insight refreshed.");
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleChatSubmit(event) {
    event.preventDefault();
    const message = chatInput.trim();
    if (!message) return;

    setChatInput("");
    setChatMessages((items) => [...items, { role: "user", content: message }]);
    setChatLoading(true);

    try {
      const response = await api.chat(message);
      setChatMessages((items) => [...items, { role: "assistant", content: response.reply }]);
    } catch (err) {
      setChatMessages((items) => [
        ...items,
        { role: "assistant", content: `I could not reach the companion service: ${err.message}` }
      ]);
    } finally {
      setChatLoading(false);
    }
  }

  function toggleTrigger(trigger) {
    setActiveLog((current) => ({
      ...current,
      mainStressors: current.mainStressors.includes(trigger)
        ? current.mainStressors.filter((item) => item !== trigger)
        : [...current.mainStressors, trigger]
    }));
  }

  const summaryCards = useMemo(
    () => [
      {
        label: "Check-ins",
        value: insights?.totalLogs || 0,
        icon: CalendarDays,
        tone: "teal"
      },
      {
        label: "Avg energy",
        value: insights?.averageEnergy || "-",
        icon: Zap,
        tone: "amber"
      },
      {
        label: "Avg mood",
        value: insights?.averageMood || "-",
        icon: HeartPulse,
        tone: "green"
      },
      {
        label: "Avg stress",
        value: insights?.averageStress || "-",
        icon: Activity,
        tone: "rose"
      }
    ],
    [insights]
  );

  if (loading) {
    return (
      <main className="loading-screen">
        <Loader2 className="spin" size={30} />
        <span>Loading FocusWell AI</span>
      </main>
    );
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <div>
          <p className="eyebrow">FocusWell AI</p>
          <h1>Mental Wellness Tracker</h1>
          <p className="subtitle">
            Daily emotional check-ins, GenAI journal analysis, hidden stress trigger detection, and coping support
            built for NEET, JEE, CUET, CAT, GATE, UPSC, and board exam aspirants.
          </p>
        </div>
        <a className="icon-button export" href={api.exportUrl} title="Export wellness data">
          <Download size={18} />
          Export
        </a>
      </header>

      {error ? <div className="alert error">{error}</div> : null}
      {toast ? <Toast message={toast} /> : null}
      {highRisk ? <SafetySupportCard profile={profile} /> : null}

      <section className="summary-grid">
        {summaryCards.map((card) => (
          <article className={`summary-card ${card.tone}`} key={card.label}>
            <card.icon size={20} />
            <span>{card.label}</span>
            <strong>{card.value}</strong>
          </article>
        ))}
      </section>

      <section className="challenge-strip" aria-label="Challenge alignment">
        <div>
          <strong>GenAI reads beyond the score.</strong>
          <span>Open-ended journals are analyzed for hidden exam pressure, emotional patterns, and coping actions.</span>
        </div>
        <div>
          <strong>Built for exam aspirants.</strong>
          <span>Backlog, mock scores, parental expectations, comparison, sleep, burnout, and self-doubt are first-class signals.</span>
        </div>
      </section>

      <section className="main-grid">
        <div className="left-stack">
          <ProfileCard profile={profile} setProfile={setProfile} onSubmit={handleProfileSubmit} />
          <WellnessCheckIn
            activeLog={activeLog}
            setActiveLog={setActiveLog}
            saving={saving}
            validationErrors={validationErrors}
            analysisError={analysisError}
            canRetryAnalysis={Boolean(savedLogForRetry?.id)}
            onSubmit={handleLogSubmit}
            onRetryAnalysis={handleAnalysisRetry}
            toggleTrigger={toggleTrigger}
          />
        </div>

      <div className="right-stack">
          <AIInsightCard analysis={latestAnalysis} />
          <CopingStrategies insights={insights} analysis={latestAnalysis} />
          <StandoutToolkit analysis={latestAnalysis} log={latestAnalyzedLog || logs[0]} />
          <ChatCompanion
            messages={chatMessages}
            value={chatInput}
            setValue={setChatInput}
            loading={chatLoading}
            onSubmit={handleChatSubmit}
          />
        </div>
      </section>

      <section className="dashboard-grid">
        <PatternDashboard logs={logs} insights={insights} />
        <RecentLogs logs={logs} />
      </section>
    </main>
  );
}

function validateCheckIn(log) {
  const errors = {};
  const journalLength = log.journalText.trim().length;
  const sleep = Number(log.sleepHours);
  const study = Number(log.studyHours);

  if (!log.moodScore) errors.moodScore = "Choose the mood that is closest to today.";
  if (!log.stressScore) errors.stressScore = "Set your stress score from 1 to 10.";
  if (!log.energyScore) errors.energyScore = "Set your energy score from 1 to 10.";
  if (!log.examType.trim()) errors.examType = "Choose the exam you are preparing for.";
  if (Number.isNaN(sleep) || sleep < 0 || sleep > 14) errors.sleepHours = "Sleep hours should be between 0 and 14.";
  if (Number.isNaN(study) || study < 0 || study > 18) errors.studyHours = "Study hours should be between 0 and 18.";
  if (journalLength < 20) errors.journalText = "Write at least 20 characters so the AI has enough context.";

  return errors;
}

function toBackendLog(log) {
  return {
    moodScore: Number(log.moodScore),
    stressScore: Number(log.stressScore),
    energyScore: Number(log.energyScore),
    sleepHours: Number(log.sleepHours),
    examType: log.examType.trim(),
    studyHours: Number(log.studyHours),
    mainStressors: log.mainStressors,
    journalText: log.journalText.trim(),
    gratitudeText: log.gratitudeText.trim(),
    createdAt: new Date().toISOString()
  };
}

function ProfileCard({ profile, setProfile, onSubmit }) {
  return (
    <form className="panel profile-panel" onSubmit={onSubmit}>
      <div className="panel-title">
        <Target size={19} />
        <h2>Exam Profile</h2>
      </div>
      <div className="form-grid compact">
        <label>
          Name
          <input
            value={profile?.displayName || ""}
            onChange={(e) => setProfile({ ...profile, displayName: e.target.value })}
          />
        </label>
        <label>
          Exam
          <select
            value={profile?.primaryExam || "JEE"}
            onChange={(e) => setProfile({ ...profile, primaryExam: e.target.value })}
          >
            {["NEET", "JEE", "CUET", "CAT", "GATE", "UPSC", "Board Exams"].map((exam) => (
              <option key={exam}>{exam}</option>
            ))}
          </select>
        </label>
        <label>
          Target date
          <input
            type="date"
            value={profile?.targetDate || ""}
            onChange={(e) => setProfile({ ...profile, targetDate: e.target.value })}
          />
        </label>
        <label>
          Daily study goal
          <input
            type="number"
            min="1"
            max="16"
            value={profile?.dailyStudyGoal || 6}
            onChange={(e) => setProfile({ ...profile, dailyStudyGoal: e.target.value })}
          />
        </label>
      </div>
      <label>
        Support contact
        <input
          value={profile?.supportContact || ""}
          placeholder="Parent, mentor, friend, counselor"
          onChange={(e) => setProfile({ ...profile, supportContact: e.target.value })}
        />
      </label>
      <button className="primary-button" type="submit">
        Save Profile
      </button>
    </form>
  );
}

function WellnessCheckIn({
  activeLog,
  setActiveLog,
  saving,
  validationErrors,
  analysisError,
  canRetryAnalysis,
  onSubmit,
  onRetryAnalysis,
  toggleTrigger
}) {
  return (
    <form className="panel checkin-panel" onSubmit={onSubmit}>
      <div className="panel-title">
        <Moon size={19} />
        <h2>Daily Wellness Check-in</h2>
      </div>

      {saving ? (
        <div className="understanding-banner" role="status" aria-live="polite">
          <Loader2 className="spin" size={18} />
          <span>Understanding your day...</span>
        </div>
      ) : null}

      {analysisError ? (
        <div className="inline-warning">
          <AlertCircle size={17} />
          <span>{analysisError}</span>
          {canRetryAnalysis ? (
            <button type="button" onClick={onRetryAnalysis} disabled={saving}>
              <RotateCcw size={15} />
              Retry AI
            </button>
          ) : null}
        </div>
      ) : null}

      <label>
        Exam type
        <select
          aria-label="Exam type"
          value={activeLog.examType}
          disabled={saving}
          onChange={(e) => setActiveLog({ ...activeLog, examType: e.target.value })}
        >
          <option value="">Choose exam</option>
          {["NEET", "JEE", "CUET", "CAT", "GATE", "UPSC", "Board Exams"].map((exam) => (
            <option key={exam}>{exam}</option>
          ))}
        </select>
        <FieldError message={validationErrors.examType} />
      </label>

      <span className="field-caption">Mood today</span>
      <div className="mood-row">
        {moods.map((mood) => (
          <button
            type="button"
            disabled={saving}
            className={activeLog.moodLabel === mood.id ? "mood selected" : "mood"}
            style={{ "--mood-color": mood.color }}
            onClick={() => setActiveLog({ ...activeLog, moodLabel: mood.id, moodScore: mood.score })}
            key={mood.id}
          >
            {mood.label}
          </button>
        ))}
      </div>
      <FieldError message={validationErrors.moodScore} />

      <div className="slider-grid">
        <RangeInput
          label="Stress"
          value={activeLog.stressScore}
          disabled={saving}
          onChange={(value) => setActiveLog({ ...activeLog, stressScore: value })}
          error={validationErrors.stressScore}
        />
        <RangeInput
          label="Energy"
          value={activeLog.energyScore}
          disabled={saving}
          onChange={(value) => setActiveLog({ ...activeLog, energyScore: value })}
          error={validationErrors.energyScore}
        />
        <RangeInput
          label="Sleep"
          suffix="h"
          min={0}
          max={14}
          value={activeLog.sleepHours}
          disabled={saving}
          onChange={(value) => setActiveLog({ ...activeLog, sleepHours: value })}
          error={validationErrors.sleepHours}
        />
        <RangeInput
          label="Study"
          suffix="h"
          min={0}
          max={18}
          value={activeLog.studyHours}
          disabled={saving}
          onChange={(value) => setActiveLog({ ...activeLog, studyHours: value })}
          error={validationErrors.studyHours}
        />
      </div>

      <div>
        <span className="field-caption">Stress triggers</span>
        <div className="chip-row">
          {triggerOptions.map((trigger) => (
            <button
              type="button"
              disabled={saving}
              className={activeLog.mainStressors.includes(trigger) ? "chip selected" : "chip"}
              onClick={() => toggleTrigger(trigger)}
              key={trigger}
            >
              {trigger}
            </button>
          ))}
        </div>
      </div>

      <label>
        Journal
        <textarea
          aria-label="Journal"
          required
          rows="6"
          placeholder="What happened today? What felt difficult, hopeful, or confusing?"
          value={activeLog.journalText}
          disabled={saving}
          onChange={(e) => setActiveLog({ ...activeLog, journalText: e.target.value })}
        />
        <div className="field-meta">
          <FieldError message={validationErrors.journalText} />
          <span>{activeLog.journalText.trim().length}/20 min</span>
        </div>
      </label>
      <label>
        One thing I appreciate today
        <input
          value={activeLog.gratitudeText}
          disabled={saving}
          onChange={(e) => setActiveLog({ ...activeLog, gratitudeText: e.target.value })}
          placeholder="A tiny win, helpful person, or moment of calm"
        />
      </label>
      <button className="primary-button" disabled={saving} type="submit">
        {saving ? <Loader2 className="spin" size={18} /> : <Sparkles size={18} />}
        {saving ? "Understanding your day..." : "Save & Analyze"}
      </button>
    </form>
  );
}

function RangeInput({ label, value, onChange, min = 1, max = 10, suffix = "", disabled = false, error = "" }) {
  const displayValue = value ?? min;
  return (
    <label className="range-field">
      <span>
        {label}
        <strong>
          {value ?? "Set"}
          {suffix}
        </strong>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        value={displayValue}
        disabled={disabled}
        onChange={(e) => onChange(Number(e.target.value))}
      />
      <FieldError message={error} />
    </label>
  );
}

function FieldError({ message }) {
  return message ? <span className="field-error">{message}</span> : null;
}

function AIInsightCard({ analysis }) {
  const isFallback = analysis?._aiMode === "fallback-mock";

  return (
    <article className="panel insight-panel" aria-live="polite">
      <div className="panel-title">
        <Brain size={19} />
        <h2>AI Wellness Insight</h2>
      </div>
      {analysis ? (
        <div className="insight-content">
          {isFallback ? <span className="mode-pill">Fallback reflection</span> : null}
          <p className="insight-summary">
            Today feels <strong>{analysis.emotionalTone}</strong>. Burnout risk is{" "}
            <strong>{analysis.burnoutRisk}</strong>, with confidence around{" "}
            <strong>{analysis.confidenceLevel}%</strong>.
          </p>
          <div className="mini-label">Pattern</div>
          <div className="chip-row">
            {(analysis.thinkingPatterns || []).map((pattern) => (
              <span className="chip soft" key={pattern}>
                {pattern}
              </span>
            ))}
          </div>
          <div className="mini-label">Detected triggers</div>
          <div className="chip-row">
            {(analysis.stressTriggers || []).map((trigger) => (
              <span className="chip soft" key={trigger}>
                {trigger}
              </span>
            ))}
          </div>
          <div className="mindfulness-box">
            <strong>{analysis.microExercise?.title}</strong>
            <span>{analysis.microExercise?.duration}</span>
            <ol>
              {(analysis.microExercise?.steps || []).map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
          </div>
          <p className="encouragement">{analysis.motivationalMessage}</p>
          {analysis.safetyFlag ? <div className="safety-note">{analysis.safetyMessage}</div> : null}
        </div>
      ) : (
        <EmptyState text="Submit a check-in to generate your first AI reflection." />
      )}
    </article>
  );
}

function CopingStrategies({ insights, analysis }) {
  const strategies = analysis?.personalizedCopingPlan?.length ? analysis.personalizedCopingPlan : [];
  return (
    <article className="panel">
      <div className="panel-title">
        <HeartPulse size={19} />
        <h2>Coping Strategy Plan</h2>
      </div>
      {strategies.length ? (
        <div className="strategy-list">
          {strategies.map((strategy, index) => (
            <div className="strategy-item" key={strategy}>
              <span>{index + 1}</span>
              <p>{strategy}</p>
            </div>
          ))}
        </div>
      ) : (
        <EmptyState text={insights?.recommendationSummary || "Your plan will appear after a wellness check-in."} />
      )}
    </article>
  );
}

function StandoutToolkit({ analysis, log }) {
  const [resetOpen, setResetOpen] = useState(false);

  if (!analysis || !log) {
    return null;
  }

  const decoder = buildPressureDecoder(analysis, log);
  const recoveryPlan = buildTomorrowRecoveryPlan(analysis, log);
  const burnoutRadar = buildBurnoutRadar(analysis, log);
  const kindReframe = buildKindReframe(log);

  return (
    <section className="panel standout-toolkit">
      <div className="panel-title">
        <Sparkles size={19} />
        <h2>Companion Toolkit</h2>
      </div>

      <div className="toolkit-grid">
        <article className="tool-card decoder-card">
          <span className="tool-label">Exam Pressure Decoder</span>
          <ToolkitRow label="Hidden pressure" value={decoder.hiddenPressure} />
          <ToolkitRow label="Real need" value={decoder.realNeed} />
          <ToolkitRow label="Tonight" value={decoder.tonightAction} />
          <ToolkitRow label="Reframe" value={decoder.thoughtReframe} />
        </article>

        <article className="tool-card reset-card">
          <span className="tool-label">2-Minute Reset</span>
          <p>Use this when your body feels ahead of your thoughts.</p>
          <button className="secondary-button" type="button" onClick={() => setResetOpen((value) => !value)}>
            {resetOpen ? "Close Reset" : "Start Reset"}
          </button>
          {resetOpen ? <TwoMinuteReset /> : null}
        </article>

        <article className="tool-card">
          <span className="tool-label">Tomorrow Recovery Plan</span>
          <ToolkitRow label="Study priority" value={recoveryPlan.studyPriority} />
          <ToolkitRow label="Wellness priority" value={recoveryPlan.wellnessPriority} />
          <ToolkitRow label="Boundary" value={recoveryPlan.boundary} />
          <ToolkitRow label="Reward" value={recoveryPlan.reward} />
          <ToolkitRow label="Sleep" value={recoveryPlan.sleepSuggestion} />
        </article>

        <article className={`tool-card radar-card ${burnoutRadar.level.toLowerCase()}`}>
          <span className="tool-label">Burnout Radar</span>
          <strong>{burnoutRadar.level}</strong>
          <p>{burnoutRadar.why}</p>
          <ToolkitRow label="Next" value={burnoutRadar.nextStep} />
        </article>

        <article className="tool-card kind-card">
          <span className="tool-label">Kind Reframe</span>
          <blockquote>{kindReframe.original}</blockquote>
          <p>{kindReframe.reframe}</p>
        </article>
      </div>
    </section>
  );
}

function ToolkitRow({ label, value }) {
  return (
    <div className="tool-row">
      <span>{label}</span>
      <p>{value}</p>
    </div>
  );
}

function TwoMinuteReset() {
  return (
    <div className="reset-guide">
      <div className="breath-orb">
        <span>Breathe</span>
      </div>
      <div className="breath-steps">
        <span>4s inhale</span>
        <span>4s hold</span>
        <span>6s exhale</span>
        <span>Repeat 4 rounds</span>
      </div>
    </div>
  );
}

function ChatCompanion({ messages, value, setValue, loading, onSubmit }) {
  return (
    <section className="panel chat-panel">
      <div className="panel-title">
        <MessageCircle size={19} />
        <h2>AI Companion</h2>
      </div>
      <div className="chat-feed" aria-live="polite">
        {messages.map((message, index) => (
          <div className={`chat-bubble ${message.role}`} key={`${message.role}-${index}`}>
            {message.content}
          </div>
        ))}
        {loading ? (
          <div className="chat-bubble assistant">
            <Loader2 className="spin" size={16} /> Thinking
          </div>
        ) : null}
      </div>
      <form className="chat-input" onSubmit={onSubmit}>
        <input
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="Ask for help with stress, focus, or motivation"
        />
        <button type="submit">Send</button>
      </form>
    </section>
  );
}

function PatternDashboard({ logs, insights }) {
  const hasLogs = logs.length > 0;
  const trendData = mergeTrendData(insights, logs);
  const studyMoodData = buildStudyMoodData(logs);
  const currentBurnoutRisk = getCurrentBurnoutRisk(logs, insights);
  const studyMoodInsight = getStudyMoodInsight(studyMoodData);

  return (
    <section className="panel pattern-dashboard">
      <div className="panel-title">
        <Activity size={19} />
        <h2>Pattern Dashboard</h2>
      </div>
      {!hasLogs ? (
        <EmptyState text="Your patterns will appear after your first check-in." />
      ) : (
        <>
          <div className="pattern-metrics">
            <MetricTile label="Average Mood" value={formatScore(insights?.averageMood)} tone="green" />
            <MetricTile label="Average Stress" value={formatScore(insights?.averageStress)} tone="rose" />
            <MetricTile label="Average Energy" value={formatScore(insights?.averageEnergy)} tone="blue" />
            <MetricTile label="Current Burnout Risk" value={currentBurnoutRisk} tone={riskTone(currentBurnoutRisk)} />
          </div>

          <div className="pattern-chart-grid">
            <article className="pattern-card wide">
              <div className="pattern-card-title">
                <h3>Mood vs Stress Trend</h3>
                <span>Last check-ins</span>
              </div>
              <ResponsiveContainer width="100%" height={280}>
                <LineChart data={trendData} margin={{ top: 8, right: 18, bottom: 8, left: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#dbe3ee" />
                  <XAxis dataKey="date" tick={{ fill: "#64748b", fontSize: 12 }} />
                  <YAxis domain={[0, 10]} tick={{ fill: "#64748b", fontSize: 12 }} />
                  <Tooltip />
                  <Legend />
                  <Line
                    type="monotone"
                    dataKey="mood"
                    name="Mood"
                    stroke="#0f766e"
                    strokeWidth={3}
                    dot={{ r: 4 }}
                    activeDot={{ r: 6 }}
                  />
                  <Line
                    type="monotone"
                    dataKey="stress"
                    name="Stress"
                    stroke="#be123c"
                    strokeWidth={3}
                    dot={{ r: 4 }}
                    activeDot={{ r: 6 }}
                  />
                </LineChart>
              </ResponsiveContainer>
              <p className="chart-note">
                This reveals emotional patterns normal trackers miss, such as mood dips that follow stress spikes from
                mock scores, backlog, or exam pressure.
              </p>
            </article>

            <article className="pattern-card">
              <div className="pattern-card-title">
                <h3>Top Stress Triggers</h3>
                <span>Journal + selected stressors</span>
              </div>
              <ResponsiveContainer width="100%" height={280}>
                <BarChart data={(insights?.commonTriggers || []).slice(0, 6)} layout="vertical" margin={{ left: 8, right: 16 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#dbe3ee" />
                  <XAxis type="number" allowDecimals={false} tick={{ fill: "#64748b", fontSize: 12 }} />
                  <YAxis dataKey="trigger" type="category" width={118} tick={{ fill: "#475569", fontSize: 12 }} />
                  <Tooltip />
                  <Bar dataKey="count" fill="#0f766e" radius={[0, 8, 8, 0]} />
                </BarChart>
              </ResponsiveContainer>
              <p className="chart-note">
                The app extracts hidden triggers from journal language, not just the mood score.
              </p>
            </article>

            <article className="pattern-card">
              <div className="pattern-card-title">
                <h3>Study Hours vs Mood</h3>
                <span>Load and emotional return</span>
              </div>
              <ResponsiveContainer width="100%" height={280}>
                <ScatterChart margin={{ top: 8, right: 18, bottom: 8, left: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#dbe3ee" />
                  <XAxis
                    type="number"
                    dataKey="studyHours"
                    name="Study hours"
                    unit="h"
                    tick={{ fill: "#64748b", fontSize: 12 }}
                  />
                  <YAxis
                    type="number"
                    dataKey="moodScore"
                    name="Mood"
                    domain={[0, 10]}
                    tick={{ fill: "#64748b", fontSize: 12 }}
                  />
                  <Tooltip cursor={{ strokeDasharray: "3 3" }} />
                  <Scatter name="Check-ins" data={studyMoodData} fill="#2563eb" />
                </ScatterChart>
              </ResponsiveContainer>
              <p className="chart-note">{studyMoodInsight}</p>
            </article>
          </div>

          <div className="day-insight-grid">
            <DayInsightCard title="Best Day" day={insights?.bestDay} kind="best" />
            <DayInsightCard title="Most Difficult Day" day={insights?.mostDifficultDay} kind="difficult" />
          </div>

          <article className="recommendation-panel">
            <Sparkles size={18} />
            <div>
              <h3>AI Recommendation Summary</h3>
              <p>{insights?.recommendationSummary}</p>
            </div>
          </article>
        </>
      )}
    </section>
  );
}

function MetricTile({ label, value, tone }) {
  return (
    <div className={`metric-tile ${tone}`}>
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function DayInsightCard({ title, day, kind }) {
  return (
    <article className={`day-card ${kind}`}>
      <span>{title}</span>
      {day ? (
        <>
          <strong>{new Date(day.date).toLocaleDateString(undefined, { month: "short", day: "numeric" })}</strong>
          <p>
            Mood {day.moodScore}/10, stress {day.stressScore}/10, energy {day.energyScore}/10
          </p>
          <small>{day.journalPreview || "No journal preview available."}</small>
        </>
      ) : (
        <p>Needs at least one check-in.</p>
      )}
    </article>
  );
}

function RecentLogs({ logs }) {
  return (
    <article className="panel recent-panel">
      <div className="panel-title">
        <CalendarDays size={19} />
        <h2>Recent Check-ins</h2>
      </div>
      {logs.length ? (
        <div className="log-list">
          {logs.slice(0, 5).map((log) => (
            <div className="log-item" key={log.id}>
              <div>
                <strong>Mood {log.moodScore}/10</strong>
                <span>{new Date(log.createdAt).toLocaleString()}</span>
              </div>
              <p>{log.journalText}</p>
            </div>
          ))}
        </div>
      ) : (
        <EmptyState text="No check-ins yet. Start with today's mood." />
      )}
    </article>
  );
}

function mergeTrendData(insights, logs = []) {
  if (logs.length) {
    return [...logs]
      .sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt))
      .slice(-14)
      .map((log) => ({
        date: new Date(log.createdAt).toLocaleDateString(undefined, { month: "short", day: "numeric" }),
        mood: Number(log.moodScore || 0),
        stress: Number(log.stressScore || 0)
      }));
  }

  const byDate = new Map();
  (insights?.moodTrend || []).forEach((item) => {
    byDate.set(item.date, { date: item.date.slice(5), mood: item.value });
  });
  (insights?.stressTrend || []).forEach((item) => {
    const existing = byDate.get(item.date) || { date: item.date.slice(5) };
    byDate.set(item.date, { ...existing, stress: item.value });
  });
  return [...byDate.values()];
}

function buildStudyMoodData(logs) {
  return [...logs]
    .sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt))
    .map((log) => ({
      studyHours: Number(log.studyHours || 0),
      moodScore: Number(log.moodScore || 0),
      date: new Date(log.createdAt).toLocaleDateString(undefined, { month: "short", day: "numeric" })
    }));
}

function getCurrentBurnoutRisk(logs, insights) {
  const latest = logs[0];
  if (latest?.burnoutRisk) return titleCase(latest.burnoutRisk);

  if (latest) {
    const stress = Number(latest.stressScore || 0);
    const energy = Number(latest.energyScore || 0);
    const sleep = Number(latest.sleepHours || 7);
    if (stress >= 8 && (energy <= 4 || sleep < 6)) return "High";
    if (stress >= 6 || energy <= 4 || sleep < 6) return "Medium";
    return "Low";
  }

  const distribution = insights?.burnoutRiskDistribution || {};
  const dominant = Object.entries(distribution).sort((a, b) => b[1] - a[1])[0]?.[0];
  return dominant ? titleCase(dominant) : "Low";
}

function getStudyMoodInsight(data) {
  if (data.length < 2) {
    return "With more check-ins, this will show whether longer study days help mood or quietly increase strain.";
  }

  const longStudyDays = data.filter((item) => item.studyHours >= 7);
  const lighterDays = data.filter((item) => item.studyHours < 7);
  const longMood = averageValue(longStudyDays, "moodScore");
  const lightMood = averageValue(lighterDays, "moodScore");

  if (longStudyDays.length && lighterDays.length && longMood + 1 < lightMood) {
    return "Long study days are linked with lower mood here, a burnout clue that simple mood trackers often miss.";
  }

  if (longStudyDays.length && lighterDays.length && longMood > lightMood + 0.8) {
    return "Higher study hours are not hurting mood yet; the key is protecting sleep and recovery alongside momentum.";
  }

  return "This connects study load with mood, helping separate productive effort from pressure that drains energy.";
}

function averageValue(items, key) {
  if (!items.length) return 0;
  return items.reduce((sum, item) => sum + Number(item[key] || 0), 0) / items.length;
}

function formatScore(value) {
  return value || value === 0 ? `${value}/10` : "-";
}

function riskTone(risk) {
  const normalized = String(risk).toLowerCase();
  if (normalized === "high") return "rose";
  if (normalized === "medium") return "amber";
  return "green";
}

function titleCase(value) {
  return String(value || "")
    .replace(/^\w/, (letter) => letter.toUpperCase());
}

function buildPressureDecoder(analysis, log) {
  const triggers = analysis.stressTriggers || log.mainStressors || [];
  const primaryTrigger = triggers[0] || "exam pressure";
  const text = `${log.journalText || ""} ${triggers.join(" ")}`.toLowerCase();

  return {
    hiddenPressure: getHiddenPressure(primaryTrigger, text),
    realNeed: getRealNeed(text, analysis),
    tonightAction:
      analysis.personalizedCopingPlan?.[0] ||
      `Pick one tiny ${log.examType || "exam"} task and stop after 25 focused minutes.`,
    thoughtReframe: buildKindReframe(log).reframe
  };
}

function getHiddenPressure(primaryTrigger, text) {
  if (text.includes("parent") || text.includes("family")) {
    return "You may be carrying family expectations, not just study pressure.";
  }
  if (text.includes("compare") || text.includes("topper") || text.includes("rank")) {
    return "The real pressure may be comparison with peers more than the syllabus itself.";
  }
  if (text.includes("backlog") || text.includes("behind")) {
    return "The backlog is making the whole exam feel urgent at once.";
  }
  if (text.includes("sleep") || text.includes("tired")) {
    return "Low rest may be making normal study stress feel heavier.";
  }
  return `${primaryTrigger} seems to be the strongest pressure point today.`;
}

function getRealNeed(text, analysis) {
  if (text.includes("panic") || Number(analysis.confidenceLevel || 100) < 35) {
    return "Your mind likely needs safety and a smaller next step before more effort.";
  }
  if (text.includes("sleep") || text.includes("tired")) {
    return "Your body needs recovery so tomorrow's study can actually stick.";
  }
  if (text.includes("parent") || text.includes("family")) {
    return "You need a calm way to show progress without absorbing every expectation.";
  }
  return "You need one clear, controllable win rather than a perfect day.";
}

function buildTomorrowRecoveryPlan(analysis, log) {
  const text = `${log.journalText || ""} ${(analysis.stressTriggers || []).join(" ")}`.toLowerCase();
  const hasBacklog = text.includes("backlog") || text.includes("behind");
  const hasSleepIssue = text.includes("sleep") || Number(log.sleepHours || 7) < 6;
  const hasComparison = text.includes("compare") || text.includes("rank") || text.includes("topper");
  const hasFamilyPressure = text.includes("parent") || text.includes("family");

  return {
    studyPriority: hasBacklog
      ? "Choose one backlog topic and finish the first 25-minute block."
      : `Revise one high-yield ${log.examType || "exam"} topic before adding anything new.`,
    wellnessPriority: hasSleepIssue ? "Protect energy with a lighter evening and earlier shutdown." : "Take one real break away from the screen.",
    boundary: hasFamilyPressure
      ? "Share one progress update, then pause marks discussion for the night."
      : hasComparison
        ? "No rank or peer comparison after your first study block."
        : "Stop after the planned block instead of stretching until guilt decides.",
    reward: "Give yourself a small guilt-free reward after the study priority is done.",
    sleepSuggestion: hasSleepIssue
      ? "Aim for a fixed sleep time and keep the last 20 minutes revision-free."
      : "Keep sleep steady; consistency matters more than one extra late-night topic."
  };
}

function buildBurnoutRadar(analysis, log) {
  const risk = titleCase(analysis.burnoutRisk || "low");
  const reasons = [];
  const stress = Number(log.stressScore || 0);
  const energy = Number(log.energyScore || 0);
  const sleep = Number(log.sleepHours || 7);
  const study = Number(log.studyHours || 0);

  if (stress >= 8) reasons.push("high stress");
  if (energy <= 4) reasons.push("low energy");
  if (sleep < 6) reasons.push("short sleep");
  if (study >= 8) reasons.push("heavy study hours");
  if ((analysis.thinkingPatterns || []).length) reasons.push("pressure patterns in the journal");

  return {
    level: risk,
    why: reasons.length
      ? `Detected from ${reasons.join(", ")}.`
      : "Current scores look steady, with no strong burnout signal yet.",
    nextStep:
      risk === "High"
        ? "Lower tonight's load and use recovery as part of the study plan."
        : risk === "Medium"
          ? "Keep the next block focused and protect a recovery break."
          : "Maintain the routine that is keeping pressure manageable."
  };
}

function buildKindReframe(log) {
  const journal = String(log.journalText || "").trim();
  const text = journal.toLowerCase();
  const original = findSelfTalk(journal);

  if (text.includes("wasted")) {
    return {
      original,
      reframe: "Today was difficult, but one focused 25-minute session can restart momentum."
    };
  }
  if (text.includes("fail") || text.includes("failure")) {
    return {
      original,
      reframe: "This fear is a signal to choose the next repair step, not proof that the result is decided."
    };
  }
  if (text.includes("behind") || text.includes("backlog")) {
    return {
      original,
      reframe: "The backlog is real, but it becomes smaller through one planned topic, not one perfect day."
    };
  }
  if (text.includes("compare") || text.includes("topper")) {
    return {
      original,
      reframe: "Someone else's pace is information, not a verdict on your ability."
    };
  }

  return {
    original,
    reframe: "This feeling deserves attention, and the next small action can still be enough for tonight."
  };
}

function findSelfTalk(journal) {
  const sentences = journal
    .split(/[.!?]/)
    .map((item) => item.trim())
    .filter(Boolean);
  const negative = sentences.find((sentence) => /wasted|fail|failure|behind|can't|cannot|topper|compare/i.test(sentence));
  return negative || sentences[0] || "I am not where I wanted to be today.";
}

function Toast({ message }) {
  return (
    <div className="toast" role="status" aria-live="polite">
      <CheckCircle2 size={18} />
      <span>{message}</span>
    </div>
  );
}

function SafetySupportCard({ profile }) {
  return (
    <article className="safety-card">
      <ShieldAlert size={24} />
      <div>
        <h2>Immediate Support</h2>
        <p>
          Your recent words may indicate serious distress. Please contact emergency services now or reach a trusted
          person immediately{profile?.supportContact ? `: ${profile.supportContact}` : "."} If you are in India, call
          112 for emergency help.
        </p>
      </div>
    </article>
  );
}

function EmptyState({ text }) {
  return <div className="empty-state">{text}</div>;
}

export { WellnessCheckIn as CheckInForm, PatternDashboard };

export default App;
