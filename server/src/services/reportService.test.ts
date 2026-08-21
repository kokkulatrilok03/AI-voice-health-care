import { describe, it, expect } from "vitest";
import { generateReport } from "./reportService";
import { CallSession } from "../types";

function makeSession(transcript: CallSession["transcript"]): CallSession {
  return {
    sessionId: "test",
    startedAt: Date.now(),
    endedAt: null,
    language: "en",
    status: "ENDED",
    messages: [],
    transcript,
    collectedData: {
      patientName: null,
      chiefComplaint: null,
      onset: null,
      duration: null,
      severity: null,
      associatedSymptoms: [],
      relevantContext: null,
      redFlags: [],
    },
    ended: true,
  };
}

describe("reportService", () => {
  it("returns a partial fallback report for an empty transcript without calling the LLM", async () => {
    const session = makeSession([]);
    const report = await generateReport(session);
    expect(report.completeness).toBe("partial");
    expect(report.patientName).toBeNull();
    expect(report.associatedSymptoms).toEqual([]);
  });
});
