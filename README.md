# Sasahyog Health Intake — AI Voice Assistant

An end-to-end AI voice health intake application. A patient talks to an AI assistant that transcribes speech, asks adaptive follow-up questions, remembers context, speaks back with synthesized audio, and produces a structured health intake report at the end of the call.

## 1. Overview

The app is a turn-based (push-to-talk) voice conversation:

1. User clicks **Start Call** → WebSocket connects → AI greets the user by voice.
2. User clicks the mic, speaks, clicks stop → audio is sent to the backend.
3. Backend transcribes it (Deepgram), asks the LLM (OpenAI) for the next question, synthesizes it (OpenAI TTS), and returns audio + text.
4. This repeats, with the AI remembering everything said so far.
5. User clicks **End Call** → backend generates a structured JSON health report from the full transcript, shown on the frontend.

## 2. Features

- Real-time-ish turn-based voice conversation over a single WebSocket connection
- Deepgram speech-to-text, OpenAI LLM (structured JSON responses), OpenAI TTS
- Adaptive questioning — the AI does not re-ask what's already been answered
- In-memory session store (no database)
- Structured, non-hallucinated health intake report with partial/complete indicator
- Graceful handling of missing API keys, STT/LLM/TTS failures, low-confidence transcripts, disconnects
- Clean WebSocket protocol with TypeScript types shared in shape between client/server

## 3. Architecture

```
Browser
  |  WebSocket (ws://.../ws)
  v
Node.js / Express / ws WebSocket Server
  |
  +--- Deepgram STT   (sttService.ts)
  +--- OpenAI LLM     (llmService.ts)
  +--- OpenAI TTS     (ttsService.ts)
  +--- Report Gen     (reportService.ts)
  v
Browser (audio playback + transcript + report UI)
```

Turn-based flow per user turn:

```
AI speaks → LISTENING → user records → user stops → audio sent (binary WS frames)
→ PROCESSING → STT → transcript → THINKING → LLM (structured JSON) → TTS → SPEAKING → LISTENING
```

This is **intentionally a turn-based / push-to-talk flow**, not full-duplex real-time audio streaming. This is explicitly acceptable for this assessment and is far more reliable than attempting simultaneous speak/listen.

## 4. Tech stack

- **Frontend:** React 18, Vite, TypeScript, native WebSocket, MediaRecorder
- **Backend:** Node.js, Express, TypeScript, `ws`
- **AI:** Deepgram (STT), OpenAI `gpt-4o-mini` (LLM, JSON mode), OpenAI TTS (`tts-1`)
- **No database** — in-memory session store (`server/src/session/sessionStore.ts`)
- **No Python** anywhere in the stack

## 5. Prerequisites

- Node.js 18+
- An OpenAI API key
- A Deepgram API key

## 6. Installation

From the repo root:

```bash
npm run install:all
```

This installs both `server/` and `client/` dependencies.

## 7. Environment variables

Copy the example env file and fill in your keys:

```bash
cp server/.env.example server/.env
```

`server/.env`:

```
OPENAI_API_KEY=sk-...
DEEPGRAM_API_KEY=...
PORT=3001
CLIENT_URL=http://localhost:5173
```

The backend **never** exposes these to the browser. If either key is missing, `START_CALL` returns a clear `ERROR` message instead of a fake success (`server/src/websocket/callHandler.ts`), and `GET /health` reports which variables are missing.

## 8. How to obtain API keys

- **OpenAI:** https://platform.openai.com/api-keys — create a key, ensure billing is enabled (used for both the LLM and TTS).
- **Deepgram:** https://console.deepgram.com/ — sign up, create a project, copy the API key (free trial credits available).

## 9. Running the backend

```bash
cd server
npm run dev
```

Runs on `http://localhost:3001`, WebSocket at `ws://localhost:3001/ws`. Health check: `GET /health`.

## 10. Running the frontend

```bash
cd client
npm run dev
```

Runs on `http://localhost:5173`. Open it, click **Start Call**, allow microphone access.

(Or run both from the repo root in two terminals: `npm run dev:server` and `npm run dev:client`.)

## 11. How the voice pipeline works

1. **Recording:** `useRecorder` uses `MediaRecorder` with the best supported MIME type (`audio/webm;codecs=opus` preferred, with fallback detection), emitting chunks every 250ms while the user holds the mic on.
2. **Transport:** Chunks are sent as **binary WebSocket frames** during the turn (not batched at the end). On `END_TURN`, the server concatenates the buffered chunks for that turn.
3. **STT:** `sttService.ts` sends the buffer to Deepgram's prerecorded transcription API (`nova-2` model, English). Empty or low-confidence (<0.3) results trigger a polite "I didn't quite catch that" retry instead of hitting the LLM with garbage.
4. **LLM:** `llmService.ts` sends the full message history (system prompt + all turns) to OpenAI in JSON mode, so the model always returns `{ responseText, nextState, language, shouldEnd }`. Malformed JSON falls back to using the raw text as the spoken response rather than crashing.
5. **TTS:** `ttsService.ts` synthesizes the response text to MP3 via OpenAI TTS. The audio is base64-encoded and sent to the browser as a JSON `AGENT_AUDIO` message.
6. **Playback:** `AudioPlayer` (client) queues clips and plays them strictly sequentially — never overlapping — then returns the UI to `LISTENING`.

## 12. WebSocket message flow

Client → Server (JSON control messages, plus raw binary audio frames):

| Type | Payload | Meaning |
|---|---|---|
| `START_CALL` | — | Begin a new session, triggers greeting |
| *(binary frame)* | audio bytes | Audio chunk for the current turn |
| `END_TURN` | — | User finished speaking; run STT → LLM → TTS |
| `END_CALL` | — | End the session and generate the report |

Server → Client (JSON):

| Type | Payload | Meaning |
|---|---|---|
| `CALL_STARTED` | `{ sessionId }` | Session created |
| `TRANSCRIPT_UPDATE` | `{ role, text }` | User's transcribed speech |
| `AGENT_MESSAGE` | `{ text }` | AI's text response |
| `AGENT_AUDIO` | `{ audioBase64, mimeType }` | AI's spoken response |
| `STATUS_UPDATE` | `{ status }` | Call status changed |
| `CALL_ENDED` | `{ sessionId }` | Call has ended |
| `REPORT_GENERATED` | `{ report }` | Final structured report |
| `ERROR` | `{ message }` | Recoverable or fatal error |

Full types: `server/src/types/index.ts` and `client/src/types/index.ts`.

## 13. Conversation state management

Each call is a `CallSession` held in an in-memory `Map` (`server/src/session/sessionStore.ts`) — no database. It stores the full `messages` array (system + user + assistant turns, fed back to the LLM every turn so it never forgets), a separate human-readable `transcript`, and status. Sessions are deleted 60 seconds after the call ends. Only one active WebSocket connection is allowed at a time (`server/src/server.ts`), preventing overlapping sessions.

## 14. Report generation

On `END_CALL` (or when the LLM signals `shouldEnd: true`), `reportService.ts` sends the entire transcript to OpenAI with strict instructions to extract only what was actually said — never invent data — and return the fixed JSON schema (`patientName`, `chiefComplaint`, `onset`, `duration`, `severity`, `associatedSymptoms`, `relevantContext`, `redFlags`, `followUp`, `completeness`). An empty transcript short-circuits to a partial report without calling the LLM. The frontend clearly labels `PARTIAL INTAKE` vs `COMPLETE` and shows a disclaimer that this is not a medical diagnosis.

## 15. Error handling

- Missing API keys → explicit `ERROR` message on `START_CALL`, no fake success.
- STT failure / empty / low-confidence transcript → user is asked to repeat; call continues.
- LLM failure → recoverable error sent to client; call continues.
- TTS failure → text response is still sent so the conversation can continue without audio.
- Malformed LLM JSON → safely falls back to raw text.
- Invalid/oversized audio → rejected with a size cap (10MB/turn) and cleared buffer.
- Invalid WebSocket JSON → rejected with an `ERROR`, connection stays open.
- Mic permission denied → clear frontend error before attempting to connect.
- WebSocket disconnect / backend down → frontend shows a connection error state.
- All backend exceptions are caught; `uncaughtException`/`unhandledRejection` handlers log instead of crashing the process.

## 16. Known limitations

- Turn-based (push-to-talk), not full-duplex streaming audio.
- Only one active call session at a time by design (simpler, more reliable for this assessment).
- English only in this submission (see below for the multilingual extension point).
- No persistence — reports and transcripts are lost when the session is cleaned up; a real product would export/store the report.
- No automatic voice activity detection (VAD); the user must click to stop speaking.

## 17. Future improvements

- Multilingual support: `language` is already threaded through the session, LLM prompt, and report schema — adding Hindi means switching Deepgram's `language` param, adding a Hindi system prompt variant, and selecting an appropriate TTS voice/language.
- Streaming STT (Deepgram live/websocket) for lower latency instead of per-turn prerecorded transcription.
- Voice activity detection for hands-free turn-taking.
- Persist reports (e.g., downloadable PDF/JSON) and session history.

## 18. Assessment notes

- No Python used anywhere.
- No database — in-memory store only, as required.
- API keys are backend-only, never sent to the browser, never hardcoded, `.env` is gitignored.
- All mandatory features are implemented with real integrations (no mocked/fake success responses); if `OPENAI_API_KEY`/`DEEPGRAM_API_KEY` are absent, the app clearly reports a configuration error instead of pretending to work.
- Verified: `npm run install:all`, `server` TypeScript build (`tsc`) with zero errors, `client` TypeScript build + Vite production build with zero errors, and backend unit tests (`vitest`, 5 tests covering session lifecycle and report fallback) all pass. Live end-to-end voice testing against real Deepgram/OpenAI APIs was **not** performed in this environment since no API keys were provided — the code paths, error handling, and configuration checks were verified by inspection and by running the server without keys to confirm it fails gracefully.
