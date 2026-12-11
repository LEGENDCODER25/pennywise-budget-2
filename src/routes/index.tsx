import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Amount, PageTitle, Panel } from "@/components/finance/AppShell";
import {
  ACCOUNT_TYPES,
  accountBalance,
  cents,
  debtAndLentTotals,
  filterTransactionsByDateRange,
  incomeTotal,
  money,
  netWorth,
  spendingBreakdown,
  toCSV,
} from "@/lib/finance";
import { SpendingStats } from "@/components/finance/SpendingStats";
import { today, useFinance } from "@/lib/finance-store";
import { CategoryPie, IncomeExpenseChart } from "@/components/finance/DashboardCharts";
import { DueReminders } from "@/components/finance/DueReminders";
import { BudgetBars } from "@/components/finance/BudgetBars";
import { BudgetInsightsCard } from "@/components/finance/BudgetInsightsCard";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Dashboard — Ledgerly" },
      { name: "description", content: "Net worth, account balances and where your money goes." },
      { property: "og:title", content: "Dashboard — Ledgerly" },
      {
        property: "og:description",
        content: "Net worth, account balances and where your money goes.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Dashboard,
});

function download(name: string, body: string, type: string) {
  const url = URL.createObjectURL(new Blob([body], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

function Dashboard() {
  const { data, reset } = useFinance();
  const currentDay = today();
  const monthKey = currentDay.slice(0, 7);
  const [period, setPeriod] = useState<"month" | "all" | "custom">("month");
  const [startDate, setStartDate] = useState(`${monthKey}-01`);
  const [endDate, setEndDate] = useState(currentDay);
  const nw = netWorth(data);
  const summary = debtAndLentTotals(data);
  const txs =
    period === "month"
      ? data.transactions.filter((t) => t.date.startsWith(monthKey))
      : period === "custom"
        ? filterTransactionsByDateRange(data.transactions, startDate, endDate)
        : data.transactions;
  const breakdown = spendingBreakdown(data, txs);
  const spent = breakdown.reduce((s, b) => s + cents(b.total), 0) / 100;
  const income = incomeTotal(data, txs);
  const stamp = currentDay;

  return (
    <>
      <PageTitle
        title="Dashboard"
        sub="Your books at a glance."
        action={
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                download(
                  `ledgerly-${stamp}.json`,
                  JSON.stringify(data, null, 2),
                  "application/json",
                )
              }
            >
              <Download className="size-4" /> Export JSON
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                download(`ledgerly-transactions-${stamp}.csv`, toCSV(data), "text/csv")
              }
            >
              <Download className="size-4" /> Export CSV
            </Button>
          </>
        }
      />

      <DueReminders />
      <section className="mb-6 grid gap-4 rounded-lg bg-primary p-6 text-primary-foreground md:grid-cols-[1.4fr_1fr_1fr]">
        <div>
          <p className="text-xs uppercase tracking-widest opacity-75">Net worth</p>
          <p className="num mt-1 text-4xl font-medium" data-testid="net-worth">
            {money(nw.net)}
          </p>
        </div>
        <div>
          <p className="text-xs uppercase tracking-widest opacity-75">Assets</p>
          <p className="num mt-1 text-2xl">{money(nw.assets)}</p>
        </div>
        <div>
          <p className="text-xs uppercase tracking-widest opacity-75">Liabilities</p>
          <p className="num mt-1 text-2xl">{money(nw.liabilities)}</p>
        </div>
        <div className="col-span-full flex flex-wrap gap-x-8 gap-y-2 border-t border-primary-foreground/20 pt-3 text-sm">
          <div>
            <span className="text-xs uppercase tracking-widest opacity-75">Debt / Borrowed</span>
            <span className="num ml-2 font-medium" data-testid="total-debt-borrowed">
              {money(summary.debtBorrowed)}
            </span>
          </div>
          <div>
            <span className="text-xs uppercase tracking-widest opacity-75">Lent</span>
            <span className="num ml-2 font-medium" data-testid="total-lent">
              {money(summary.lent)}
            </span>
          </div>
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-[1fr_1.4fr]">
        <Panel title="Account balances">
          {data.accounts.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No accounts yet.{" "}
              <Link to="/accounts" className="text-primary underline">
                Add one
              </Link>
              .
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {data.accounts.map((a) => (
                <li key={a.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate font-medium">
                      {a.name}
                      {a.includeInTotal === false && (
                        <span className="ml-2 text-xs text-muted-foreground">Excluded</span>
                      )}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {ACCOUNT_TYPES.find((t) => t.value === a.type)?.label}
                    </p>
                  </div>
                  <Amount value={accountBalance(data, a.id)} />
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-semibold">Spending breakdown</h2>
            <div className="grid grid-cols-3 gap-1 rounded-md bg-muted p-0.5 text-xs">
              <Button
                size="sm"
                variant={period === "month" ? "secondary" : "ghost"}
                onClick={() => setPeriod("month")}
              >
                This month
              </Button>
              <Button
                size="sm"
                variant={period === "all" ? "secondary" : "ghost"}
                onClick={() => setPeriod("all")}
              >
                All time
              </Button>
              <Button
                size="sm"
                variant={period === "custom" ? "secondary" : "ghost"}
                onClick={() => setPeriod("custom")}
              >
                Between dates
              </Button>
            </div>
          </div>
          {period === "custom" && (
            <div className="mb-4 grid gap-2 sm:grid-cols-2">
              <div className="space-y-1">
                <label className="text-xs text-muted-foreground" htmlFor="stats-start-date">
                  Start date
                </label>
                <Input
                  id="stats-start-date"
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="h-8 text-xs"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-muted-foreground" htmlFor="stats-end-date">
                  End date
                </label>
                <Input
                  id="stats-end-date"
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="h-8 text-xs"
                />
              </div>
            </div>
          )}
          <div className="mb-4 flex gap-6 text-sm">
            <span>
              Spent <span className="num font-medium text-loss">{money(spent)}</span>
            </span>
            <span>
              Income <span className="num font-medium text-gain">{money(income)}</span>
            </span>
          </div>
          <SpendingStats data={data} txs={txs} />
        </Panel>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Panel title="Income vs. expenses">
          <IncomeExpenseChart />
        </Panel>
        <Panel
          title={`Category spending · ${
            period === "month"
              ? "this month"
              : period === "all"
                ? "all time"
                : `${startDate || "start"} to ${endDate || "end"}`
          }`}
        >
          <CategoryPie txs={txs} />
        </Panel>
      </div>
      {data.budgets.length > 0 && (
        <Panel className="mt-6">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-lg font-semibold">Budgets this month</h2>
            <Link to="/budgets" className="text-sm text-primary underline">
              Manage
            </Link>
          </div>
          <BudgetBars month={monthKey} />
        </Panel>
      )}

      <BudgetInsightsCard />

      <div className="mt-10 flex flex-wrap gap-2 border-t border-border pt-4 text-xs text-muted-foreground">
        <span className="mr-2 self-center">Data lives only in this browser.</span>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => confirm("Replace everything with sample data?") && reset("sample")}
        >
          Load sample data
        </Button>
        <Button
          variant="ghost"
          size="sm"
          className="text-destructive"
          onClick={() =>
            confirm("Erase all accounts, transactions, categories and debts?") && reset("empty")
          }
        >
          Erase all data
        </Button>
      </div>
    </>
  );
}
