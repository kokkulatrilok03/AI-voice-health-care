import { CallStatus } from "../types";

const STATUS_LABEL: Record<CallStatus, string> = {
  IDLE: "Ready to begin",
  CONNECTING: "Connecting...",
  LISTENING: "Listening...",
  PROCESSING: "Processing...",
  THINKING: "Thinking...",
  SPEAKING: "AI is speaking...",
  ENDED: "Call ended",
  ERROR: "Something went wrong",
};

const STATUS_COLOR: Record<CallStatus, string> = {
  IDLE: "#6b7280",
  CONNECTING: "#f59e0b",
  LISTENING: "#10b981",
  PROCESSING: "#3b82f6",
  THINKING: "#8b5cf6",
  SPEAKING: "#0ea5e9",
  ENDED: "#6b7280",
  ERROR: "#ef4444",
};

export function StatusIndicator({ status }: { status: CallStatus }) {
  return (
    <div className="status-indicator">
      <span className="status-dot" style={{ backgroundColor: STATUS_COLOR[status] }} />
      <span className="status-text">{STATUS_LABEL[status]}</span>
    </div>
  );
}
