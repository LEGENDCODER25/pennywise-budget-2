import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BudgetInsightsCard } from "@/components/finance/BudgetInsightsCard";
import { FinanceProvider } from "@/lib/finance-store";
import {
  buildInsightConfig,
  GEMINI_MODEL,
  MAX_OUTPUT_TOKENS,
  mapGeminiError,
} from "@/server/gemini";

describe("Gemini free-tier configuration", () => {
  it("uses gemini-3.1-flash-lite and caps output at 500 tokens", () => {
    expect(GEMINI_MODEL).toBe("gemini-3.1-flash-lite");
    expect(MAX_OUTPUT_TOKENS).toBe(500);

    const config = buildInsightConfig();
    expect(config.maxOutputTokens).toBe(500);
    expect(config.systemInstruction).toContain("500 tokens");
  });

  it("maps 404 NOT_FOUND and 403 key errors cleanly", () => {
    expect(mapGeminiError({ status: 404, message: "NOT_FOUND" }).status).toBe(404);
    expect(mapGeminiError({ status: 403, message: "PERMISSION_DENIED" }).status).toBe(403);
    expect(mapGeminiError({ status: 429, message: "RESOURCE_EXHAUSTED" }).status).toBe(429);
  });
});

describe("BudgetInsightsCard", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("submits a prompt to /api/ai/insights and renders the response", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify({ insight: "Spending looks balanced this month." }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );

    render(
      <FinanceProvider>
        <BudgetInsightsCard />
      </FinanceProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Summarize this month's spending" }));

    await waitFor(() => {
      expect(screen.getByText("Spending looks balanced this month.")).toBeInTheDocument();
    });

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/ai/insights",
      expect.objectContaining({ method: "POST" }),
    );
  });

  it("shows a timeout error without hanging when the insights request aborts", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValueOnce(
      new DOMException("The operation was aborted.", "AbortError"),
    );

    render(
      <FinanceProvider>
        <BudgetInsightsCard />
      </FinanceProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Where can I reduce expenses?" }));

    await waitFor(() => {
      expect(screen.getByText("Insights request timed out. Please try again.")).toBeInTheDocument();
    });
    expect(screen.getByRole("button", { name: "Ask" })).toBeInTheDocument();
  });

  it("opens FinanceProvider with sample data when localStorage throws SecurityError", async () => {
    const getItemSpy = vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new DOMException("Access denied", "SecurityError");
    });

    render(
      <FinanceProvider>
        <BudgetInsightsCard />
      </FinanceProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText("Budget insights")).toBeInTheDocument();
    });
    expect(getItemSpy).toHaveBeenCalled();
  });
});
