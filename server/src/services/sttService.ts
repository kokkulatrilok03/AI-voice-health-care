import { createClient } from "@deepgram/sdk";
import { env } from "../config/env";

export interface SttResult {
  text: string;
  confidence: number;
}

let deepgramClient: ReturnType<typeof createClient> | null = null;

function getClient() {
  if (!env.DEEPGRAM_API_KEY) {
    throw new Error("DEEPGRAM_API_KEY is not configured");
  }
  if (!deepgramClient) {
    deepgramClient = createClient(env.DEEPGRAM_API_KEY);
  }
  return deepgramClient;
}

/**
 * Transcribes a raw audio buffer (webm/opus from MediaRecorder) using Deepgram.
 * Returns empty text with 0 confidence if nothing useful is found.
 */
export async function transcribeAudio(audioBuffer: Buffer): Promise<SttResult> {
  if (!audioBuffer || audioBuffer.length < 500) {
    return { text: "", confidence: 0 };
  }

  const client = getClient();

  const { result, error } = await client.listen.prerecorded.transcribeFile(audioBuffer, {
    model: "nova-2",
    smart_format: true,
    language: "en",
    mimetype: "audio/webm",
  });

  if (error) {
    throw new Error(`Deepgram STT failed: ${error.message || String(error)}`);
  }

  const channel = result?.results?.channels?.[0];
  const alt = channel?.alternatives?.[0];

  if (!alt || !alt.transcript || alt.transcript.trim().length === 0) {
    return { text: "", confidence: 0 };
  }

  return {
    text: alt.transcript.trim(),
    confidence: alt.confidence ?? 0,
  };
}
