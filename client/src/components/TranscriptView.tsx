import { TranscriptEntry } from "../types";

export function TranscriptView({ transcript }: { transcript: TranscriptEntry[] }) {
  if (transcript.length === 0) {
    return <div className="transcript-empty">The conversation will appear here once the call starts.</div>;
  }
  return (
    <div className="transcript">
      {transcript.map((entry, i) => (
        <div key={i} className={`transcript-bubble ${entry.role}`}>
          <span className="bubble-label">{entry.role === "assistant" ? "Assistant" : "You"}</span>
          <p>{entry.text}</p>
        </div>
      ))}
    </div>
  );
}
