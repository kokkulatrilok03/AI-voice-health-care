import OpenAI from "openai";
import { env, getLlmProvider } from "../config/env";
import { ConversationMessage, LlmTurnResponse } from "../types";

let client: OpenAI | null = null;

/**
 * Groq exposes an OpenAI-compatible Chat Completions API, so the same SDK
 * works for both — we just point the base URL and model at whichever
 * provider is configured. Groq (free tier) is preferred when available.
 */
function getClient(): { client: OpenAI; model: string } {
  const provider = getLlmProvider();
  if (!provider) {
    throw new Error("No LLM provider configured (set GROQ_API_KEY or OPENAI_API_KEY)");
  }
  if (!client) {
    client =
      provider === "groq"
        ? new OpenAI({ apiKey: env.GROQ_API_KEY, baseURL: "https://api.groq.com/openai/v1" })
        : new OpenAI({ apiKey: env.OPENAI_API_KEY });
  }
  const model = provider === "groq" ? "openai/gpt-oss-20b" : "gpt-4o-mini";
  return { client, model };
}

export const SYSTEM_PROMPT = `You are a warm, empathetic health intake assistant for a clinic. Your job is to conduct a structured but natural pre-visit intake conversation with a patient over voice. You are NOT a doctor.

Rules:
- Ask exactly ONE question at a time.
- Never diagnose, never suggest a diagnosis, never prescribe or recommend medication, never give dangerous medical instructions.
- Clearly this is intake only, not medical advice or diagnosis.
- Be concise: 1-3 short sentences per turn, natural spoken language (this will be read aloud by TTS).
- Remember everything the patient has already said. NEVER re-ask something already answered or already mentioned unprompted.
- If the patient mentions multiple symptoms in one answer, acknowledge them and don't ask about them again separately.
- If an answer is vague, ask ONE useful, specific follow-up.
- Information to collect (not necessarily in this order, skip what's already known):
  1. Patient name
  2. Primary concern / chief complaint
  3. Onset (when it started)
  4. Duration (how long it's been going on)
  5. Severity
  6. Associated symptoms
  7. Relevant context (medical history, triggers, medications, etc. if volunteered)
  8. Any red-flag information the patient mentions (e.g. severe chest pain, difficulty breathing, fainting) — note it, do not panic, and gently suggest they seek urgent care if something sounds serious, but do not diagnose.
- Once you have gathered name, chief complaint, onset, duration, severity, and asked about associated symptoms/context (roughly 6-9 total exchanges), wrap up warmly and set shouldEnd to true.
- Always respond with ONLY a single JSON object matching this exact schema, no markdown, no extra text:
{"responseText": string, "nextState": string, "language": "en", "shouldEnd": boolean}`;

function extractJsonObject(text: string): string | null {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) return null;
  return text.slice(start, end + 1);
}

function safeParseLlmResponse(raw: string): LlmTurnResponse {
  try {
    const cleaned = raw.trim().replace(/^```json/i, "").replace(/^```/, "").replace(/```$/, "").trim();
    // Free-form (non-JSON-mode) responses can include prose before/after the
    // JSON object, so pull out just the { ... } span before parsing.
    const jsonSpan = extractJsonObject(cleaned) ?? cleaned;
    const parsed = JSON.parse(jsonSpan);
    if (typeof parsed.responseText === "string") {
      return {
        responseText: parsed.responseText,
        nextState: typeof parsed.nextState === "string" ? parsed.nextState : "in_progress",
        language: "en",
        shouldEnd: Boolean(parsed.shouldEnd),
      };
    }
  } catch {
    // fall through
  }
  // Fallback: use the raw text as the spoken response so the conversation doesn't crash.
  return {
    responseText: raw.trim() || "Could you tell me a bit more about that?",
    nextState: "in_progress",
    language: "en",
    shouldEnd: false,
  };
}

export async function getNextTurn(messages: ConversationMessage[]): Promise<LlmTurnResponse> {
  const { client, model } = getClient();
  const chatMessages = messages.map((m) => ({ role: m.role, content: m.content }));

  try {
    const completion = await client.chat.completions.create({
      model,
      temperature: 0.4,
      messages: chatMessages,
      response_format: { type: "json_object" },
    });
    return safeParseLlmResponse(completion.choices[0]?.message?.content || "");
  } catch (err) {
    // Some providers (e.g. Groq) hard-fail instead of degrading gracefully
    // when they can't satisfy strict JSON mode. Retry once in free-form
    // mode and let safeParseLlmResponse's fallback path handle the rest,
    // so a single formatting hiccup doesn't kill the conversation.
    console.warn("[LLM] JSON mode failed, retrying in free-form mode:", (err as Error).message);
    const completion = await client.chat.completions.create({
      model,
      temperature: 0.4,
      messages: chatMessages,
    });
    return safeParseLlmResponse(completion.choices[0]?.message?.content || "");
  }
}

export function buildGreetingMessage(): ConversationMessage {
  return {
    role: "assistant",
    content:
      "Hello, I'm your health intake assistant. I'll ask you a few questions to understand your concern. What is your name?",
  };
}
