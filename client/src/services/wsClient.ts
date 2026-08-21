import { ServerMessage } from "../types";

const WS_URL = (import.meta.env.VITE_WS_URL as string) || "ws://localhost:3001/ws";

export function createWebSocket(onMessage: (msg: ServerMessage) => void, onClose: () => void, onError: () => void) {
  const ws = new WebSocket(WS_URL);
  ws.binaryType = "arraybuffer";

  ws.onmessage = (event) => {
    if (typeof event.data === "string") {
      try {
        const msg: ServerMessage = JSON.parse(event.data);
        onMessage(msg);
      } catch {
        // ignore malformed message
      }
    }
  };

  ws.onclose = () => onClose();
  ws.onerror = () => onError();

  return ws;
}

export function sendJson(ws: WebSocket, data: unknown) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(data));
  }
}

export function sendBinary(ws: WebSocket, data: ArrayBuffer) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(data);
  }
}
