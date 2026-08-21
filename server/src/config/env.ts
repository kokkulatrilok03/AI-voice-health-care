import dotenv from "dotenv";
dotenv.config();

export const env = {
  PORT: parseInt(process.env.PORT || "3001", 10),
  CLIENT_URL: process.env.CLIENT_URL || "http://localhost:5173",
  OPENAI_API_KEY: process.env.OPENAI_API_KEY || "",
  DEEPGRAM_API_KEY: process.env.DEEPGRAM_API_KEY || "",
  GROQ_API_KEY: process.env.GROQ_API_KEY || "",
};

/** LLM provider: Groq (free tier) is preferred if configured, else OpenAI. */
export function getLlmProvider(): "groq" | "openai" | null {
  if (env.GROQ_API_KEY) return "groq";
  if (env.OPENAI_API_KEY) return "openai";
  return null;
}

export function checkRequiredKeys(): string[] {
  const missing: string[] = [];
  if (!getLlmProvider()) missing.push("GROQ_API_KEY or OPENAI_API_KEY");
  if (!env.DEEPGRAM_API_KEY) missing.push("DEEPGRAM_API_KEY");
  return missing;
}
