import { useCall } from "./hooks/useCall";
import { StatusIndicator } from "./components/StatusIndicator";
import { TranscriptView } from "./components/TranscriptView";
import { ReportCard } from "./components/ReportCard";
import "./styles/App.css";

export default function App() {
  const { status, transcript, report, error, isRecording, startCall, beginTurn, endTurn, endCall } = useCall();

  const callActive = status !== "IDLE" && status !== "ENDED" && status !== "ERROR";
  const canStart = status === "IDLE" || status === "ENDED" || status === "ERROR";
  const canTalk = status === "LISTENING";

  return (
    <div className="app">
      <header className="app-header">
        <h1>Sasahyog Health Intake Assistant</h1>
        <p>A voice-based AI assistant that gathers your health concerns before your visit.</p>
      </header>

      <main className="app-main">
        <div className="call-panel">
          <StatusIndicator status={status} />

          <div className="call-controls">
            <button className="btn btn-start" disabled={!canStart} onClick={startCall}>
              Start Call
            </button>
            <button className="btn btn-end" disabled={!callActive} onClick={endCall}>
              End Call
            </button>
          </div>

          {callActive && (
            <div className="mic-controls">
              <button
                className={`btn btn-mic ${isRecording ? "recording" : ""}`}
                disabled={!canTalk && !isRecording}
                onClick={isRecording ? endTurn : beginTurn}
              >
                {isRecording ? "⏹ Stop Speaking" : "🎤 Hold to Speak"}
              </button>
              <span className="mic-hint">
                {isRecording ? "Recording — click Stop when done" : "Click the mic, speak, then click Stop"}
              </span>
            </div>
          )}

          {error && <div className="error-banner">{error}</div>}
        </div>

        <div className="transcript-panel">
          <h2>Conversation</h2>
          <TranscriptView transcript={transcript} />
        </div>

        {status === "ENDED" && !report && !error && (
          <div className="generating-report">Generating report...</div>
        )}

        {report && (
          <div className="report-panel">
            <ReportCard report={report} />
          </div>
        )}
      </main>
    </div>
  );
}
