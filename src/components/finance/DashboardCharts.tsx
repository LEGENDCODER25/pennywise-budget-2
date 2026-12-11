import { useState } from "react";
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { money, monthlyIncomeExpense, spendingBreakdown, type Transaction } from "@/lib/finance";
import { today, useFinance } from "@/lib/finance-store";
import { Button } from "@/components/ui/button";

const COLORS = ["var(--chart-1)", "var(--chart-2)", "var(--chart-3)", "var(--chart-4)", "var(--chart-5)", "var(--primary)"];
const fmt = (v: unknown) => money(Number(v));

export function IncomeExpenseChart() {
  const { data } = useFinance();
  const [months, setMonths] = useState(6);
  const rows = monthlyIncomeExpense(data, today(), months);
  return (
    <div>
      <div className="mb-2 flex justify-end gap-1">
        {[3, 6, 12].map((m) => (
          <Button key={m} size="sm" variant={months === m ? "secondary" : "ghost"} onClick={() => setMonths(m)}>
            {m} mo
          </Button>
        ))}
      </div>
      <div className="h-64" data-testid="income-expense-chart">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows} margin={{ left: -10, right: 4 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
            <XAxis dataKey="label" tickLine={false} axisLine={false} fontSize={12} />
            <YAxis tickLine={false} axisLine={false} fontSize={11} tickFormatter={(v: number) => `$${Math.round(v / 100) / 10}k`} />
            <Tooltip formatter={fmt} cursor={{ fill: "var(--muted)" }} />
            <Bar dataKey="income" name="Income" fill="var(--gain)" radius={[4, 4, 0, 0]} />
            <Bar dataKey="expenses" name="Expenses" fill="var(--loss)" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

export function CategoryPie({ txs }: { txs: Transaction[] }) {
  const { data } = useFinance();
  const [active, setActive] = useState<string | null>(null);
  const rows = spendingBreakdown(data, txs).filter((b) => b.total > 0);
  if (!rows.length) return <p className="text-sm text-muted-foreground">No spending in this period.</p>;
  const sel = rows.find((r) => r.categoryId === active);
  const shown = sel ? sel.subs.filter((s) => s.total > 0) : rows.map((r) => ({ id: r.categoryId, name: r.name, total: r.total }));
  return (
    <div>
      <p className="mb-1 text-sm text-muted-foreground">
        {sel ? (
          <>
            {sel.name} sub-categories ·{" "}
            <button className="text-primary underline" onClick={() => setActive(null)}>All categories</button>
          </>
        ) : (
          "Tap a slice to see its sub-categories"
        )}
      </p>
      <div className="grid items-center gap-4 sm:grid-cols-[14rem_1fr]">
        <div className="h-56" data-testid="category-pie">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={shown}
                dataKey="total"
                nameKey="name"
                innerRadius="50%"
                outerRadius="90%"
                paddingAngle={2}
                onClick={(_, i) => !sel && setActive(rows[i]?.categoryId ?? null)}
                className={sel ? "" : "cursor-pointer"}
              >
                {shown.map((s, i) => (
                  <Cell key={s.id || i} fill={COLORS[i % COLORS.length]} stroke="var(--card)" />
                ))}
              </Pie>
              <Tooltip formatter={fmt} />
            </PieChart>
          </ResponsiveContainer>
        </div>
        <ul className="space-y-1.5 text-sm">
          {shown.map((s, i) => (
            <li key={s.id || i} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2">
              <span className="size-3 rounded-sm" style={{ background: COLORS[i % COLORS.length] }} />
              <button className="truncate text-left" disabled={!!sel} onClick={() => setActive(rows[i]?.categoryId ?? null)}>
                {s.name}
              </button>
              <span className="num">{money(s.total)}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
