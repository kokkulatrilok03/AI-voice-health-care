export type CallStatus =
  | "IDLE"
  | "CONNECTING"
  | "LISTENING"
  | "PROCESSING"
  | "THINKING"
  | "SPEAKING"
  | "ENDED"
  | "ERROR";

export interface ConversationMessage {
  role: "system" | "assistant" | "user";
  content: string;
}

export interface CollectedData {
  patientName: string | null;
  chiefComplaint: string | null;
  onset: string | null;
  duration: string | null;
  severity: string | null;
  associatedSymptoms: string[];
  relevantContext: string | null;
  redFlags: string[];
}

export interface CallSession {
  sessionId: string;
  startedAt: number;
  endedAt: number | null;
  language: "en";
  status: CallStatus;
  messages: ConversationMessage[];
  transcript: { role: "user" | "assistant"; text: string; timestamp: number }[];
  collectedData: CollectedData;
  ended: boolean;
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

export interface LlmTurnResponse {
  responseText: string;
  nextState: string;
  language: "en";
  shouldEnd: boolean;
}

// ---- WebSocket protocol ----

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
