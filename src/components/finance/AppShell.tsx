import { Link } from "@tanstack/react-router";
import { useEffect, useState, type ReactNode } from "react";
import { Home, Package, Plus, Settings, Wallet } from "lucide-react";
import { TransactionDialog } from "./TransactionForm";
import { AutoBackupWatcher } from "./AutoBackupWatcher";
import { useFinance } from "@/lib/finance-store";

const OPENING_TIMEOUT_MS = 3000;

const NAV = [
  { to: "/", label: "Dashboard" },
  { to: "/transactions", label: "Transactions" },
  { to: "/accounts", label: "Accounts" },
  { to: "/categories", label: "Categories" },
  { to: "/debts", label: "Debts & Loans" },
  { to: "/budgets", label: "Budgets" },
  { to: "/stock", label: "Stock" },
  { to: "/settings", label: "Settings" },
] as const;

export function AppShell({ children }: { children: ReactNode }) {
  const { ready } = useFinance();
  const [fallbackReady, setFallbackReady] = useState(false);
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    if (ready) return;
    const timer = setTimeout(() => setFallbackReady(true), OPENING_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [ready]);

  const showContent = ready || fallbackReady;

  return (
    <div className="min-h-screen">
      <header className="border-b border-border bg-paper">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-4 md:flex-row md:items-center md:justify-between">
          <Link to="/" className="flex items-baseline gap-2">
            <span className="font-display text-2xl font-semibold text-primary">Ledgerly</span>
            <span className="text-xs uppercase tracking-widest text-muted-foreground">
              personal books
            </span>
          </Link>
          <nav className="-mx-1 flex gap-1 overflow-x-auto">
            {NAV.map((n) => (
              <Link
                key={n.to}
                to={n.to}
                activeOptions={{ exact: n.to === "/" }}
                className="shrink-0 rounded-md px-3 py-1.5 text-sm text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                activeProps={{
                  className:
                    "bg-primary text-primary-foreground hover:bg-primary hover:text-primary-foreground",
                }}
              >
                {n.label}
              </Link>
            ))}
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 pt-8 pb-28 md:pb-8">
        {showContent ? (
          children
        ) : (
          <p className="text-sm text-muted-foreground">Opening your books…</p>
        )}
      </main>
      <BottomNav onAdd={() => setAdding(true)} />
      {showContent && <AutoBackupWatcher />}
      {showContent && <TransactionDialog open={adding} onOpenChange={setAdding} />}
    </div>
  );
}

const TABS = [
  { to: "/", label: "Dashboard", icon: Home },
  { to: "/accounts", label: "Accounts", icon: Wallet },
  { to: "/stock", label: "Stock", icon: Package },
  { to: "/settings", label: "Settings", icon: Settings },
] as const;

function BottomNav({ onAdd }: { onAdd: () => void }) {
  const tab = (t: (typeof TABS)[number]) => (
    <Link
      key={t.to}
      to={t.to}
      activeOptions={{ exact: t.to === "/" }}
      className="flex flex-col items-center gap-0.5 py-2 text-[11px] text-muted-foreground"
      activeProps={{ className: "text-primary font-medium" }}
    >
      <t.icon className="size-5" />
      {t.label}
    </Link>
  );
  return (
    <nav
      aria-label="Bottom navigation"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-paper/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
    >
      <div className="mx-auto grid max-w-md grid-cols-5 items-center">
        {tab(TABS[0])}
        {tab(TABS[1])}
        <button
          type="button"
          aria-label="Add transaction"
          onClick={onAdd}
          className="mx-auto -mt-5 flex size-14 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg"
        >
          <Plus className="size-7" />
        </button>
        {tab(TABS[2])}
        {tab(TABS[3])}
      </div>
    </nav>
  );
}

export function PageTitle({
  title,
  sub,
  action,
}: {
  title: string;
  sub?: string;
  action?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <h1 className="text-3xl font-semibold">{title}</h1>
        {sub && <p className="mt-1 text-sm text-muted-foreground">{sub}</p>}
      </div>
      {action && <div className="flex shrink-0 flex-wrap gap-2">{action}</div>}
    </div>
  );
}

export function Panel({
  title,
  children,
  className = "",
}: {
  title?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`rounded-lg border border-border bg-card p-5 ${className}`}>
      {title && <h2 className="mb-4 text-lg font-semibold">{title}</h2>}
      {children}
    </section>
  );
}

export function Amount({ value, className = "" }: { value: number; className?: string }) {
  const fmt = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(value);
  return <span className={`num ${value < 0 ? "text-loss" : ""} ${className}`}>{fmt}</span>;
}
