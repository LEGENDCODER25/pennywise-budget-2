import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import {
  GEMINI_MODEL,
  MAX_OUTPUT_TOKENS,
  generateBudgetInsight,
  mapGeminiError,
} from "@/server/gemini";
import { getGeminiRateLimiter, rateLimitHeaders } from "@/server/rate-limiter";

const RequestSchema = z.object({
  question: z.string().trim().min(1, "Enter a question first.").max(500),
  ledgerSummary: z.string().max(4000).optional(),
});

export const Route = createFileRoute("/api/ai/insights")({
  server: {
    handlers: {
      GET: async () => {
        const status = getGeminiRateLimiter().status();
        return Response.json(
          {
            model: GEMINI_MODEL,
            maxOutputTokens: MAX_OUTPUT_TOKENS,
            limits: status,
          },
          { headers: rateLimitHeaders(status) },
        );
      },
      POST: async ({ request }) => {
        let rawBody: unknown;
        try {
          rawBody = await request.json();
        } catch {
          return Response.json({ error: "Invalid JSON payload." }, { status: 400 });
        }

        const parsed = RequestSchema.safeParse(rawBody);
        if (!parsed.success) {
          return Response.json(
            { error: parsed.error.issues[0]?.message ?? "Invalid request." },
            { status: 400 },
          );
        }

        const limiter = getGeminiRateLimiter();
        const limitResult = limiter.consume();
        const headers = rateLimitHeaders(limitResult);

        if (!limitResult.allowed) {
          const windowLabel =
            limitResult.reason === "minute"
              ? `${limitResult.limitMinute} requests per minute`
              : `${limitResult.limitDay} requests per day`;
          return Response.json(
            {
              error: `Rate limit reached (${windowLabel}). Try again in ${limitResult.retryAfterSeconds}s.`,
              code: "RATE_LIMIT_EXCEEDED",
              reason: limitResult.reason,
              retryAfterSeconds: limitResult.retryAfterSeconds,
              limits: {
                limitMinute: limitResult.limitMinute,
                remainingMinute: limitResult.remainingMinute,
                limitDay: limitResult.limitDay,
                remainingDay: limitResult.remainingDay,
              },
            },
            { status: 429, headers },
          );
        }

        try {
          const result = await generateBudgetInsight({
            question: parsed.data.question,
            ledgerSummary: parsed.data.ledgerSummary,
          });
          return Response.json(
            {
              ...result,
              limits: {
                limitMinute: limitResult.limitMinute,
                remainingMinute: limitResult.remainingMinute,
                limitDay: limitResult.limitDay,
                remainingDay: limitResult.remainingDay,
              },
            },
            { status: 200, headers },
          );
        } catch (error) {
          const mapped = mapGeminiError(error);
          return Response.json({ error: mapped.message }, { status: mapped.status, headers });
        }
      },
    },
  },
});
