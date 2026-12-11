import type { ReactNode } from "react";
import { budgetProgress, money } from "@/lib/finance";
import { useFinance } from "@/lib/finance-store";

type Row = ReturnType<typeof budgetProgress>[number];

export function BudgetBars({ month, action }: { month: string; action?: (b: Row) => ReactNode }) {
  const { data } = useFinance();
  const rows = budgetProgress(data, month);
  if (!rows.length) return <p className="text-sm text-muted-foreground">No budgets yet.</p>;
  return (
    <ul className="space-y-4">
      {rows.map((b) => {
        const over = b.left < 0;
        return (
          <li key={b.categoryId}>
            <div className="mb-1 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 text-sm">
              <span className="truncate font-medium">{b.name}</span>
              <span className="flex items-center gap-1">
                <span className="num">
                  {money(b.spent)} / {money(b.budget)}
                </span>
                {action?.(b)}
              </span>
            </div>
            <div
              className="h-2.5 overflow-hidden rounded-full bg-muted"
              role="progressbar"
              aria-label={`${b.name} budget used`}
              aria-valuenow={b.pct}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <div
                className={`h-full rounded-full ${over ? "bg-loss" : b.pct >= 80 ? "bg-chart-1" : "bg-gain"}`}
                style={{ width: `${Math.min(100, Math.max(0, b.pct))}%` }}
              />
            </div>
            <p className={`mt-1 text-xs ${over ? "text-loss" : "text-muted-foreground"}`}>
              {over ? `${money(-b.left)} over budget` : `${money(b.left)} left`} · {b.pct}%
            </p>
          </li>
        );
      })}
    </ul>
  );
}
