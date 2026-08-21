import WebSocket from "ws";
import { createSession, getSession, endSession, deleteSession } from "../session/sessionStore";
import { transcribeAudio } from "../services/sttService";
import { getNextTurn, buildGreetingMessage, SYSTEM_PROMPT } from "../services/llmService";
import { synthesizeSpeech } from "../services/ttsService";
import { generateReport } from "../services/reportService";
import { checkRequiredKeys } from "../config/env";
import { CallSession, ServerMessage } from "../types";

const MAX_AUDIO_BYTES = 10 * 1024 * 1024; // 10MB safety cap per turn

function send(ws: WebSocket, message: ServerMessage) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(message));
  }
}

function sendError(ws: WebSocket, message: string) {
  send(ws, { type: "ERROR", payload: { message } });
}

function sendStatus(ws: WebSocket, status: CallSession["status"]) {
  send(ws, { type: "STATUS_UPDATE", payload: { status } });
}

async function speak(ws: WebSocket, session: CallSession, text: string) {
  send(ws, { type: "AGENT_MESSAGE", payload: { text } });
  session.transcript.push({ role: "assistant", text, timestamp: Date.now() });

  try {
    const audio = await synthesizeSpeech(text);
    sendStatus(ws, "SPEAKING");
    session.status = "SPEAKING";
    send(ws, {
      type: "AGENT_AUDIO",
      payload: { audioBase64: audio.toString("base64"), mimeType: "audio/mpeg" },
    });
  } catch (err) {
    console.error("[TTS] failed:", (err as Error).message);
    sendError(ws, "Voice playback failed, but the conversation will continue via text.");
  }

  sendStatus(ws, "LISTENING");
  session.status = "LISTENING";
}

export function handleConnection(ws: WebSocket) {
  let session: CallSession | null = null;
  const audioChunks: Buffer[] = [];
  let totalAudioBytes = 0;

  ws.on("message", async (data: WebSocket.RawData, isBinary: boolean) => {
    try {
      if (isBinary) {
        if (!session || session.ended) return;
        const chunk = Buffer.isBuffer(data) ? data : Buffer.from(data as ArrayBuffer);
        totalAudioBytes += chunk.length;
        if (totalAudioBytes > MAX_AUDIO_BYTES) {
          sendError(ws, "Audio too large for this turn.");
          audioChunks.length = 0;
          totalAudioBytes = 0;
          return;
        }
        audioChunks.push(chunk);
        return;
      }

      let msg: { type?: string };
      try {
        msg = JSON.parse(data.toString());
      } catch {
        sendError(ws, "Invalid message format.");
        return;
      }

      switch (msg.type) {
        case "START_CALL": {
          const missing = checkRequiredKeys();
          if (missing.length > 0) {
            sendError(ws, `Server is missing configuration: ${missing.join(", ")}. Add them to server/.env`);
            return;
          }
          session = createSession();
          session.messages.push({ role: "system", content: SYSTEM_PROMPT });
          const greeting = buildGreetingMessage();
          session.messages.push(greeting);

          send(ws, { type: "CALL_STARTED", payload: { sessionId: session.sessionId } });
          sendStatus(ws, "PROCESSING");
          await speak(ws, session, greeting.content);
          break;
        }

        case "END_TURN": {
          if (!session || session.ended) {
            sendError(ws, "No active call session.");
            return;
          }
          sendStatus(ws, "PROCESSING");
          session.status = "PROCESSING";

          const audioBuffer = Buffer.concat(audioChunks);
          audioChunks.length = 0;
          totalAudioBytes = 0;

          let sttResult;
          try {
            sttResult = await transcribeAudio(audioBuffer);
          } catch (err) {
            console.error("[STT] failed:", (err as Error).message);
            sendError(ws, "I had trouble hearing that. Could you try again?");
            sendStatus(ws, "LISTENING");
            session.status = "LISTENING";
            return;
          }

          if (!sttResult.text || sttResult.confidence < 0.3) {
            const retryText = "I didn't quite catch that. Could you please repeat?";
            await speak(ws, session, retryText);
            return;
          }

          send(ws, { type: "TRANSCRIPT_UPDATE", payload: { role: "user", text: sttResult.text } });
          session.transcript.push({ role: "user", text: sttResult.text, timestamp: Date.now() });
          session.messages.push({ role: "user", content: sttResult.text });

          sendStatus(ws, "THINKING");
          session.status = "THINKING";

          let turn;
          try {
            turn = await getNextTurn(session.messages);
          } catch (err) {
            console.error("[LLM] failed:", (err as Error).message);
            sendError(ws, "I'm having trouble processing that right now. Let's try again.");
            sendStatus(ws, "LISTENING");
            session.status = "LISTENING";
            return;
          }

          session.messages.push({ role: "assistant", content: turn.responseText });
          await speak(ws, session, turn.responseText);

          if (turn.shouldEnd) {
            await finishCall(ws, session);
          }
          break;
        }

        case "END_CALL": {
          if (!session || session.ended) {
            sendError(ws, "No active call session.");
            return;
          }
          await finishCall(ws, session);
          break;
        }

        default:
          sendError(ws, `Unknown message type: ${msg.type}`);
      }
    } catch (err) {
      console.error("[WS] unhandled error:", err);
      sendError(ws, "An unexpected server error occurred.");
    }
  });

  ws.on("close", () => {
    if (session && !session.ended) {
      endSession(session.sessionId);
      setTimeout(() => session && deleteSession(session.sessionId), 60_000);
    }
  });

  ws.on("error", (err) => {
    console.error("[WS] socket error:", err.message);
  });
}

async function finishCall(ws: WebSocket, session: CallSession) {
  endSession(session.sessionId);
  send(ws, { type: "CALL_ENDED", payload: { sessionId: session.sessionId } });
  sendStatus(ws, "ENDED");

  try {
    const report = await generateReport(session);
    send(ws, { type: "REPORT_GENERATED", payload: { report } });
  } catch (err) {
    console.error("[Report] failed:", (err as Error).message);
    sendError(ws, "Could not generate the final report due to a server error.");
  }

  setTimeout(() => deleteSession(session.sessionId), 60_000);
}
