import { useCallback, useRef, useState } from "react";
import { CallStatus, HealthReport, ServerMessage, TranscriptEntry } from "../types";
import { createWebSocket, sendBinary, sendJson } from "../services/wsClient";
import { AudioPlayer } from "../services/audioPlayer";
import { useRecorder } from "./useRecorder";

export function useCall() {
  const [status, setStatus] = useState<CallStatus>("IDLE");
  const [transcript, setTranscript] = useState<TranscriptEntry[]>([]);
  const [report, setReport] = useState<HealthReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isRecording, setIsRecording] = useState(false);

  const wsRef = useRef<WebSocket | null>(null);
  const playerRef = useRef<AudioPlayer | null>(null);
  const callActiveRef = useRef(false);

  if (!playerRef.current) {
    playerRef.current = new AudioPlayer({
      onStart: () => setStatus("SPEAKING"),
      onEnd: () => {
        if (callActiveRef.current) setStatus("LISTENING");
      },
    });
  }

  const recorder = useRecorder((buf) => {
    sendBinary(wsRef.current!, buf);
  });

  const handleServerMessage = useCallback((msg: ServerMessage) => {
    switch (msg.type) {
      case "CALL_STARTED":
        callActiveRef.current = true;
        break;
      case "STATUS_UPDATE": {
        const s = (msg.payload as { status: CallStatus }).status;
        // SPEAKING/LISTENING are normally driven by AudioPlayer callbacks so
        // playback timing matches the UI, but honor the server's LISTENING
        // status too as a fallback (e.g. TTS failed and no audio will ever play).
        if (s !== "SPEAKING") setStatus(s);
        break;
      }
      case "TRANSCRIPT_UPDATE": {
        const p = msg.payload as { role: "user" | "assistant"; text: string };
        setTranscript((prev) => [...prev, { role: p.role, text: p.text, timestamp: Date.now() }]);
        break;
      }
      case "AGENT_MESSAGE": {
        const p = msg.payload as { text: string };
        setTranscript((prev) => [...prev, { role: "assistant", text: p.text, timestamp: Date.now() }]);
        break;
      }
      case "AGENT_AUDIO": {
        const p = msg.payload as { audioBase64: string; mimeType: string };
        playerRef.current?.enqueue(p.audioBase64, p.mimeType);
        break;
      }
      case "CALL_ENDED":
        callActiveRef.current = false;
        setStatus("ENDED");
        break;
      case "REPORT_GENERATED": {
        const p = msg.payload as { report: HealthReport };
        setReport(p.report);
        break;
      }
      case "ERROR": {
        const p = msg.payload as { message: string };
        setError(p.message);
        break;
      }
    }
  }, []);

  const startCall = useCallback(async () => {
    setError(null);
    setReport(null);
    setTranscript([]);
    setStatus("CONNECTING");

    try {
      await navigator.mediaDevices.getUserMedia({ audio: true }); // permission check up front
    } catch {
      setError("Microphone permission was denied. Please allow microphone access to start the call.");
      setStatus("ERROR");
      return;
    }

    const ws = createWebSocket(
      handleServerMessage,
      () => {
        if (callActiveRef.current) {
          setError("Connection to the server was lost.");
          setStatus("ERROR");
          callActiveRef.current = false;
        }
      },
      () => {
        setError("Could not connect to the server. Is the backend running?");
        setStatus("ERROR");
      }
    );
    wsRef.current = ws;

    ws.onopen = () => {
      sendJson(ws, { type: "START_CALL" });
    };
  }, [handleServerMessage]);

  const beginTurn = useCallback(async () => {
    if (!wsRef.current || status !== "LISTENING") return;
    setIsRecording(true);
    await recorder.start();
  }, [recorder, status]);

  const endTurn = useCallback(async () => {
    if (!wsRef.current) return;
    await recorder.stop(); // wait for the final audio blob to be sent before END_TURN
    setIsRecording(false);
    sendJson(wsRef.current, { type: "END_TURN" });
  }, [recorder]);

  const endCall = useCallback(async () => {
    if (!wsRef.current) return;
    if (isRecording) {
      await recorder.stop();
      setIsRecording(false);
    }
    playerRef.current?.stop();
    sendJson(wsRef.current, { type: "END_CALL" });
    setStatus("PROCESSING");
  }, [isRecording, recorder]);

  return { status, transcript, report, error, isRecording, startCall, beginTurn, endTurn, endCall };
}
