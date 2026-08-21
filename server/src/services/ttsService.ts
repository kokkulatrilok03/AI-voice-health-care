import { env } from "../config/env";

const DEEPGRAM_TTS_URL = "https://api.deepgram.com/v1/speak?model=aura-asteria-en";

/**
 * Converts text to speech using Deepgram Aura TTS (English). Returns an mp3
 * audio buffer. Deepgram is used for both STT and TTS so a single free-tier
 * key covers the whole voice pipeline.
 */
export async function synthesizeSpeech(text: string): Promise<Buffer> {
  if (!text || text.trim().length === 0) {
    throw new Error("Cannot synthesize empty text");
  }
  if (!env.DEEPGRAM_API_KEY) {
    throw new Error("DEEPGRAM_API_KEY is not configured");
  }

  const response = await fetch(DEEPGRAM_TTS_URL, {
    method: "POST",
    headers: {
      Authorization: `Token ${env.DEEPGRAM_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ text }),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => response.statusText);
    throw new Error(`Deepgram TTS failed (${response.status}): ${errText}`);
  }

  const arrayBuffer = await response.arrayBuffer();
  return Buffer.from(arrayBuffer);
}
