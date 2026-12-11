import { GoogleGenAI } from "@google/genai";

export const GEMINI_MODEL = "gemini-3.1-flash-lite";
export const MAX_OUTPUT_TOKENS = 500;

const SYSTEM_INSTRUCTION = [
  "You are a concise personal finance assistant inside Ledgerly.",
  "Give practical, accurate observations grounded strictly in the user's provided ledger summary.",
  "Keep your entire answer short, clear, and well under 350 words (strictly within 500 tokens).",
  "Use plain text with short bullet points when listing figures; never invent numbers that were not provided.",
].join(" ");

export class GeminiConfigError extends Error {
  readonly statusCode = 500;
  constructor(message: string) {
    super(message);
    this.name = "GeminiConfigError";
  }
}

export interface InsightRequest {
  question: string;
  ledgerSummary?: string | undefined;
}

export interface InsightResponse {
  insight: string;
  model: string;
  maxOutputTokens: number;
}

function getClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new GeminiConfigError(
      "GEMINI_API_KEY is not configured. Add it in Settings > Secrets to enable AI insights.",
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

function extractStatusCode(error: unknown): number | undefined {
  if (!error || typeof error !== "object") return undefined;
  const record = error as { status?: unknown; statusCode?: unknown };
  if (typeof record.status === "number") return record.status;
  if (typeof record.statusCode === "number") return record.statusCode;
  return undefined;
}

function isRetryableError(error: unknown): boolean {
  const status = extractStatusCode(error);
  return status === 500 || status === 502 || status === 503 || status === 504;
}

export function buildInsightConfig() {
  return {
    systemInstruction: SYSTEM_INSTRUCTION,
    maxOutputTokens: MAX_OUTPUT_TOKENS,
  };
}

export async function generateBudgetInsight({
  question,
  ledgerSummary,
}: InsightRequest): Promise<InsightResponse> {
  const ai = getClient();
  const prompt = ledgerSummary?.trim()
    ? `Ledger summary:\n${ledgerSummary.trim()}\n\nUser question: ${question.trim()}`
    : question.trim();

  const maxAttempts = 2;
  let lastError: unknown;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 12_000);
    try {
      const response = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: prompt,
        config: {
          ...buildInsightConfig(),
          abortSignal: controller.signal,
        },
      });

      const text = response.text?.trim();
      if (!text) {
        throw new Error("The model returned an empty response.");
      }

      return {
        insight: text,
        model: GEMINI_MODEL,
        maxOutputTokens: MAX_OUTPUT_TOKENS,
      };
    } catch (error) {
      lastError = error;
      if (attempt < maxAttempts && isRetryableError(error)) {
        await new Promise((resolve) => setTimeout(resolve, 400 * attempt));
        continue;
      }
      throw error;
    } finally {
      clearTimeout(timeoutId);
    }
  }

  throw lastError;
}

export function mapGeminiError(error: unknown): { status: number; message: string } {
  if (error instanceof GeminiConfigError) {
    return { status: error.statusCode, message: error.message };
  }

  if (error instanceof DOMException && error.name === "AbortError") {
    return {
      status: 504,
      message: "Gemini request timed out. Please try again.",
    };
  }

  const status = extractStatusCode(error);
  const rawMessage = error instanceof Error ? error.message : String(error);

  if (status === 429 || rawMessage.includes("RESOURCE_EXHAUSTED")) {
    return {
      status: 429,
      message: "Free-tier API quota reached. Please wait a moment before trying again.",
    };
  }
  if (
    status === 403 ||
    status === 401 ||
    rawMessage.includes("PERMISSION_DENIED") ||
    rawMessage.includes("API_KEY_INVALID")
  ) {
    return {
      status: 403,
      message: "Gemini API key was rejected. Check GEMINI_API_KEY in Settings > Secrets.",
    };
  }
  if (status === 404 || rawMessage.includes("NOT_FOUND")) {
    return {
      status: 404,
      message: rawMessage || "Requested Gemini model was not found.",
    };
  }
  if (status === 400) {
    return {
      status: 400,
      message: rawMessage || "Invalid request sent to Gemini.",
    };
  }

  return {
    status: 502,
    message: rawMessage || "Failed to generate insight.",
  };
}
