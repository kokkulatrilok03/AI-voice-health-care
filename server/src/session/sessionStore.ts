import { v4 as uuidv4 } from "uuid";
import { CallSession } from "../types";

const sessions = new Map<string, CallSession>();

export function createSession(): CallSession {
  const session: CallSession = {
    sessionId: uuidv4(),
    startedAt: Date.now(),
    endedAt: null,
    language: "en",
    status: "CONNECTING",
    messages: [],
    transcript: [],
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
    ended: false,
  };
  sessions.set(session.sessionId, session);
  return session;
}

export function getSession(sessionId: string): CallSession | undefined {
  return sessions.get(sessionId);
}

export function endSession(sessionId: string): void {
  const s = sessions.get(sessionId);
  if (s) {
    s.ended = true;
    s.endedAt = Date.now();
    s.status = "ENDED";
  }
}

export function deleteSession(sessionId: string): void {
  sessions.delete(sessionId);
}

export function sessionCount(): number {
  return sessions.size;
}
