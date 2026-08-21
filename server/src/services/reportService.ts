import OpenAI from "openai";
import { env, getLlmProvider } from "../config/env";
import { CallSession, HealthReport } from "../types";

let client: OpenAI | null = null;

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

function extractJsonObject(text: string): string | null {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) return null;
  return text.slice(start, end + 1);
}

const REPORT_PROMPT = `You are generating a structured health intake report from a conversation transcript between an intake assistant and a patient. Read the ENTIRE conversation and extract only what was actually stated. NEVER invent, assume, or infer information that was not explicitly said. If something was not mentioned, use null (or an empty array for list fields).

Do not diagnose. Do not invent severity or symptoms. Preserve uncertainty ("Not provided" is acceptable for string fields the user asked for but never received).

Respond with ONLY a single JSON object matching exactly this schema:
{
  "patientName": string | null,
  "chiefComplaint": string | null,
  "onset": string | null,
  "duration": string | null,
  "severity": string | null,
  "associatedSymptoms": string[],
  "relevantContext": string | null,
  "redFlags": string[],
  "followUp": string | null,
  "completeness": "complete" | "partial"
}

Mark "completeness" as "complete" only if patientName, chiefComplaint, onset, duration, and severity were all captured. Otherwise mark "partial".`;

function fallbackReport(): HealthReport {
  return {
    patientName: null,
    chiefComplaint: null,
    onset: null,
    duration: null,
    severity: null,
    associatedSymptoms: [],
    relevantContext: null,
    redFlags: [],
    followUp: null,
    completeness: "partial",
  };
}

export async function generateReport(session: CallSession): Promise<HealthReport> {
  if (session.transcript.length === 0) {
    return fallbackReport();
  }

  const { client, model } = getClient();
  const transcriptText = session.transcript
    .map((t) => `${t.role === "user" ? "Patient" : "Assistant"}: ${t.text}`)
    .join("\n");

  const reportMessages = [
    { role: "system" as const, content: REPORT_PROMPT },
    { role: "user" as const, content: `Transcript:\n${transcriptText}` },
  ];

  let raw: string;
  try {
    const completion = await client.chat.completions.create({
      model,
      temperature: 0.1,
      response_format: { type: "json_object" },
      messages: reportMessages,
    });
    raw = completion.choices[0]?.message?.content || "";
  } catch (err) {
    // Some providers (e.g. Groq) hard-fail instead of degrading gracefully
    // when they can't satisfy strict JSON mode. Retry once in free-form
    // mode; the prompt already demands JSON-only output.
    console.warn("[Report] JSON mode failed, retrying in free-form mode:", (err as Error).message);
    const completion = await client.chat.completions.create({
      model,
      temperature: 0.1,
      messages: reportMessages,
    });
    raw = completion.choices[0]?.message?.content || "";
  }

  try {
    const cleaned = raw.trim().replace(/^```json/i, "").replace(/^```/, "").replace(/```$/, "").trim();
    const jsonSpan = extractJsonObject(cleaned) ?? cleaned;
    const parsed = JSON.parse(jsonSpan);
    return {
      patientName: parsed.patientName ?? null,
      chiefComplaint: parsed.chiefComplaint ?? null,
      onset: parsed.onset ?? null,
      duration: parsed.duration ?? null,
      severity: parsed.severity ?? null,
      associatedSymptoms: Array.isArray(parsed.associatedSymptoms) ? parsed.associatedSymptoms : [],
      relevantContext: parsed.relevantContext ?? null,
      redFlags: Array.isArray(parsed.redFlags) ? parsed.redFlags : [],
      followUp: parsed.followUp ?? null,
      completeness: parsed.completeness === "complete" ? "complete" : "partial",
    };
  } catch {
    return fallbackReport();
  }
}
