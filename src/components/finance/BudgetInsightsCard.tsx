import { useState } from "react";
import { Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Panel } from "@/components/finance/AppShell";
import {
  accountBalance,
  budgetProgress,
  debtRemaining,
  incomeTotal,
  money,
  netWorth,
  spendingBreakdown,
  type FinanceData,
} from "@/lib/finance";
import { useFinance } from "@/lib/finance-store";

const QUICK_PROMPTS = [
  "Summarize this month's spending",
  "Where can I reduce expenses?",
  "Review my budgets and debts",
] as const;

function buildLedgerSummary(data: FinanceData): string {
  const monthKey = new Date().toISOString().slice(0, 7);
  const monthTxs = data.transactions.filter((t) => t.date.startsWith(monthKey));
  const nw = netWorth(data);
  const income = incomeTotal(data, monthTxs);
  const categories = spendingBreakdown(data, monthTxs).slice(0, 8);
  const spent = categories.reduce((sum, item) => sum + item.total, 0);
  const budgets = budgetProgress(data, monthKey);
  const activeDebts = data.debts
    .map((d) => ({ name: d.name, remaining: debtRemaining(data, d.id), rate: d.interestRate }))
    .filter((d) => d.remaining > 0);

  const lines = [
    `Month: ${monthKey}`,
    `Net worth: ${money(nw.net)} (Assets ${money(nw.assets)}, Liabilities ${money(nw.liabilities)})`,
    `This month: Income ${money(income)}, Spent ${money(spent)}`,
    `Accounts: ${
      data.accounts
        .slice(0, 8)
        .map((a) => `${a.name} ${money(accountBalance(data, a.id))}`)
        .join("; ") || "None"
    }`,
    `Top categories this month: ${
      categories.map((c) => `${c.name} ${money(c.total)}`).join("; ") || "None"
    }`,
  ];

  if (budgets.length > 0) {
    lines.push(
      `Budgets: ${budgets
        .map((b) => `${b.name} ${money(b.spent)}/${money(b.budget)} (${b.pct}%)`)
        .join("; ")}`,
    );
  }

  if (activeDebts.length > 0) {
    lines.push(
      `Debts: ${activeDebts
        .map((d) => `${d.name} ${money(d.remaining)} at ${d.rate}% APR`)
        .join("; ")}`,
    );
  }

  return lines.join("\n");
}

export function BudgetInsightsCard() {
  const { data } = useFinance();
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const askInsight = async (promptText: string) => {
    const trimmed = promptText.trim();
    if (!trimmed || loading) return;

    setLoading(true);
    setError(null);
    setQuestion(trimmed);

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 15_000);

    try {
      const response = await fetch("/api/ai/insights", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question: trimmed,
          ledgerSummary: buildLedgerSummary(data),
        }),
        signal: controller.signal,
      });

      const payload = (await response.json().catch(() => ({}))) as {
        insight?: string;
        error?: string;
      };

      if (!response.ok) {
        setAnswer(null);
        setError(payload.error ?? `Request failed (${response.status}).`);
        return;
      }

      setAnswer(payload.insight ?? "No insight returned.");
    } catch (err) {
      setAnswer(null);
      if (err instanceof DOMException && err.name === "AbortError") {
        setError("Insights request timed out. Please try again.");
      } else {
        setError("Could not reach the insights service. Please try again.");
      }
    } finally {
      clearTimeout(timeoutId);
      setLoading(false);
    }
  };

  return (
    <Panel className="mt-6">
      <div className="mb-3 flex items-center gap-2">
        <Sparkles className="size-4 text-primary" />
        <h2 className="text-lg font-semibold">Budget insights</h2>
      </div>
      <p className="mb-4 text-sm text-muted-foreground">
        Ask a question about your current balances, spending, budgets, or debts.
      </p>

      <div className="mb-3 flex flex-wrap gap-2">
        {QUICK_PROMPTS.map((preset) => (
          <Button
            key={preset}
            type="button"
            variant="outline"
            size="sm"
            disabled={loading}
            onClick={() => void askInsight(preset)}
          >
            {preset}
          </Button>
        ))}
      </div>

      <form
        className="flex flex-col gap-2 sm:flex-row"
        onSubmit={(e) => {
          e.preventDefault();
          void askInsight(question);
        }}
      >
        <Input
          aria-label="Ask about your budget"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="e.g. How am I tracking against my grocery budget?"
          maxLength={500}
          disabled={loading}
        />
        <Button type="submit" disabled={loading || !question.trim()}>
          {loading ? "Thinking…" : "Ask"}
        </Button>
      </form>

      {error && (
        <p className="mt-4 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      )}

      {answer && (
        <div className="mt-4 whitespace-pre-line rounded-md border border-border bg-muted/40 p-4 text-sm leading-relaxed text-foreground">
          {answer}
        </div>
      )}
    </Panel>
  );
}
