import React from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { CheckInForm, PatternDashboard } from "./App.jsx";

const baseLog = {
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

describe("CheckInForm", () => {
  it("renders core daily check-in fields", () => {
    render(
      <CheckInForm
        activeLog={baseLog}
        setActiveLog={vi.fn()}
        saving={false}
        validationErrors={{}}
        analysisError=""
        canRetryAnalysis={false}
        onSubmit={vi.fn()}
        onRetryAnalysis={vi.fn()}
        toggleTrigger={vi.fn()}
      />
    );

    expect(screen.getByText("Daily Wellness Check-in")).toBeInTheDocument();
    expect(screen.getByLabelText("Exam type")).toBeInTheDocument();
    expect(screen.getByLabelText("Journal")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /save & analyze/i })).toBeInTheDocument();
  });
});

describe("PatternDashboard", () => {
  it("renders the empty dashboard state", () => {
    render(
      <PatternDashboard
        logs={[]}
        insights={{
          totalLogs: 0,
          averageMood: 0,
          averageStress: 0,
          averageEnergy: 0,
          moodTrend: [],
          stressTrend: [],
          commonTriggers: [],
          burnoutRiskDistribution: { low: 0, medium: 0, high: 0 },
          bestDay: null,
          mostDifficultDay: null,
          recommendationSummary: ""
        }}
      />
    );

    expect(screen.getByText("Pattern Dashboard")).toBeInTheDocument();
    expect(screen.getByText("Your patterns will appear after your first check-in.")).toBeInTheDocument();
  });
});
