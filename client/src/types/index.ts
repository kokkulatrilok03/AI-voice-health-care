export type CallStatus =
  | "IDLE"
  | "CONNECTING"
  | "LISTENING"
  | "PROCESSING"
  | "THINKING"
  | "SPEAKING"
  | "ENDED"
  | "ERROR";

export interface TranscriptEntry {
  role: "user" | "assistant";
  text: string;
  timestamp: number;
}

export interface HealthReport {
  patientName: string | null;
  chiefComplaint: string | null;
  onset: string | null;
  duration: string | null;
  severity: string | null;
  associatedSymptoms: string[];
  relevantContext: string | null;
  redFlags: string[];
  followUp: string | null;
  completeness: "complete" | "partial";
}

export type ClientMessageType = "START_CALL" | "AUDIO_CHUNK" | "END_TURN" | "END_CALL";

export interface ClientMessage {
  type: ClientMessageType;
  sessionId?: string;
}

export type ServerMessageType =
  | "CALL_STARTED"
  | "TRANSCRIPT_UPDATE"
  | "AGENT_MESSAGE"
  | "AGENT_AUDIO"
  | "STATUS_UPDATE"
  | "CALL_ENDED"
  | "REPORT_GENERATED"
  | "ERROR";

export interface ServerMessage {
  type: ServerMessageType;
  payload?: unknown;
}
