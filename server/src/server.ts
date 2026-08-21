import express from "express";
import cors from "cors";
import http from "http";
import { WebSocketServer } from "ws";
import { env, checkRequiredKeys } from "./config/env";
import { handleConnection } from "./websocket/callHandler";
import { sessionCount } from "./session/sessionStore";

const app = express();
app.use(cors({ origin: env.CLIENT_URL }));
app.use(express.json());

app.get("/health", (_req, res) => {
  const missing = checkRequiredKeys();
  res.json({
    ok: true,
    configured: missing.length === 0,
    missingEnvVars: missing,
    activeSessions: sessionCount(),
  });
});

const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: "/ws" });

let activeConnection = false;

wss.on("connection", (ws) => {
  if (activeConnection) {
    ws.send(JSON.stringify({ type: "ERROR", payload: { message: "Another call is already in progress." } }));
    ws.close();
    return;
  }
  activeConnection = true;
  handleConnection(ws);
  ws.on("close", () => {
    activeConnection = false;
  });
});

process.on("uncaughtException", (err) => {
  console.error("[FATAL] Uncaught exception:", err);
});
process.on("unhandledRejection", (err) => {
  console.error("[FATAL] Unhandled rejection:", err);
});

server.listen(env.PORT, () => {
  const missing = checkRequiredKeys();
  console.log(`Server listening on port ${env.PORT}`);
  if (missing.length > 0) {
    console.warn(`WARNING: missing environment variables: ${missing.join(", ")}. See server/.env.example`);
  }
});
