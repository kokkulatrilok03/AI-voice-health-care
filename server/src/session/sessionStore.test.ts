import { describe, it, expect } from "vitest";
import { createSession, getSession, endSession, deleteSession } from "./sessionStore";

describe("sessionStore", () => {
  it("creates a session with default state", () => {
    const s = createSession();
    expect(s.sessionId).toBeTruthy();
    expect(s.status).toBe("CONNECTING");
    expect(s.messages).toEqual([]);
    expect(s.transcript).toEqual([]);
    expect(s.ended).toBe(false);
  });

  it("retrieves a session by id", () => {
    const s = createSession();
    expect(getSession(s.sessionId)?.sessionId).toBe(s.sessionId);
  });

  it("ends a session", () => {
    const s = createSession();
    endSession(s.sessionId);
    const updated = getSession(s.sessionId);
    expect(updated?.ended).toBe(true);
    expect(updated?.status).toBe("ENDED");
    expect(updated?.endedAt).not.toBeNull();
  });

  it("deletes a session", () => {
    const s = createSession();
    deleteSession(s.sessionId);
    expect(getSession(s.sessionId)).toBeUndefined();
  });
});
