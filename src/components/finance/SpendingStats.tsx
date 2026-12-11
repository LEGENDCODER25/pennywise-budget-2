import { useState } from "react";
import { ArrowLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  money,
  spendingBreakdown,
  tagBreakdown,
  type FinanceData,
  type Transaction,
} from "@/lib/finance";

export function SpendingStats({ data, txs }: { data: FinanceData; txs: Transaction[] }) {
  const [categoryId, setCategory] = useState<string | null>(null);
  const [subId, setSub] = useState<string | null>(null);
  const breakdown = spendingBreakdown(data, txs);
  const cat = breakdown.find((c) => c.categoryId === categoryId);
  const sub = cat?.subs.find((s) => s.id === subId);
  const level = cat ? (sub ? "Tags" : "Subcategories") : "Categories";
  const rows = cat
    ? sub
      ? tagBreakdown(data, cat.categoryId, sub.id, txs).map((t) => ({ id: t.name, ...t }))
      : cat.subs
    : breakdown.map((c) => ({ id: c.categoryId, name: c.name, total: c.total }));
  const max = Math.max(1, ...rows.map((r) => Math.abs(r.total)));
  return (
    <div>
      <div className="mb-3 flex items-center gap-2 text-sm">
        {cat && (
          <Button
            variant="ghost"
            size="icon"
            aria-label="Back to spending totals"
            onClick={() => (sub ? setSub(null) : setCategory(null))}
          >
            <ArrowLeft className="size-4" />
          </Button>
        )}
        <span className="min-w-0 break-words font-medium">
          {cat ? `${cat.name}${sub ? ` › ${sub.name}` : ""} · ${level}` : level}
        </span>
      </div>
      {!rows.length ? (
        <p className="text-sm text-muted-foreground">No spending in this period.</p>
      ) : (
        <ul className="space-y-3">
          {rows.map((r) => (
            <li key={r.id}>
              <Button
                variant="ghost"
                className="h-auto w-full justify-between gap-2 whitespace-normal px-0 text-left"
                onClick={() => {
                  if (!cat) {
                    setCategory(r.id);
                    setSub(null);
                  } else if (!sub) setSub(r.id);
                }}
                disabled={!!sub}
              >
                <span className="min-w-0 break-words">{r.name}</span>
                <span className="flex shrink-0 items-center gap-2">
                  <span className={`num ${r.total < 0 ? "text-gain" : ""}`}>{money(r.total)}</span>
                  {!sub && <ChevronRight className="size-4" />}
                </span>
              </Button>
              <div className="mt-1 h-2 overflow-hidden rounded-full bg-muted">
                <div
                  className={`h-full rounded-full ${r.total < 0 ? "bg-gain" : "bg-accent"}`}
                  style={{ width: `${(Math.abs(r.total) / max) * 100}%` }}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
