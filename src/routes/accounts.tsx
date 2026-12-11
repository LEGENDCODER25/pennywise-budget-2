import { createFileRoute, Link } from "@tanstack/react-router";
import { useConfirm } from "@/components/finance/ConfirmDialog";
import { useState } from "react";
import { CalendarPlus, Pencil, Trash2, Volume2 } from "lucide-react";
import { PaybackDialog } from "@/components/finance/PaybackDialog";
import { SOUNDS, downloadFile, playSound } from "@/lib/sounds";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { CollectionDialog } from "@/components/finance/CollectionDialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Amount, PageTitle, Panel } from "@/components/finance/AppShell";
import { NativeSelect } from "@/components/finance/NativeSelect";
import {
  ACCOUNT_TYPES,
  accountBalance,
  accountTypeLabel,
  cents,
  isTransactionForAccount,
  lentRemaining,
  money,
  icsReminder,
  nextDueDate,
  payableOwed,
  paybacks,
  uid,
  type ReminderSound,
  type Account,
  type AccountType,
  type Transaction,
} from "@/lib/finance";
import { today, useFinance } from "@/lib/finance-store";

export const Route = createFileRoute("/accounts")({
  head: () => ({
    meta: [
      { title: "Accounts — Ledgerly" },
      {
        name: "description",
        content: "Manage checking, savings, credit card, cash and loan accounts.",
      },
      { property: "og:title", content: "Accounts — Ledgerly" },
      {
        property: "og:description",
        content: "Manage checking, savings, credit card, cash and loan accounts.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Accounts,
});

function Accounts() {
  const { data, update } = useFinance();
  const [editId, setEditId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [type, setType] = useState<AccountType>("checking");
  const [opening, setOpening] = useState("");
  const [defaultMode, setMode] = useState<"income" | "expense">("expense");
  const [includeInTotal, setInclude] = useState(true);
  const [collect, setCollect] = useState<Transaction | null>(null);
  const [lender, setLender] = useState("");
  const [statementDay, setStatementDay] = useState("");
  const [dueDay, setDueDay] = useState("");
  const [sound, setSound] = useState<ReminderSound>("chime");
  const [payback, setPayback] = useState<Account | null>(null);
  const payables = data.accounts.filter((a) => a.type === "payable");
  const personAccounts = data.accounts.filter((a) => a.type === "person");
  const legacyLoans = data.transactions
    .filter((t) => t.kind === "lent" && !t.personAccountId)
    .sort((a, b) => b.date.localeCompare(a.date));
  const legacyByBorrower = Array.from(
    legacyLoans
      .reduce((map, l) => {
        const key = l.borrower?.trim() || "Other";
        const list = map.get(key) ?? [];
        list.push(l);
        map.set(key, list);
        return map;
      }, new Map<string, Transaction[]>())
      .entries(),
  );

  const [view, setView] = useState<"list" | "grid">("list");
  const ask = useConfirm();
  const actions = (a: Account) => (
    <>
      {a.dueDay && (
        <Button
          variant="ghost"
          size="icon"
          aria-label={`Download .ics Calendar Reminder for ${a.name}`}
          title="Download .ics Calendar Reminder"
          onClick={() =>
            downloadFile(
              `${a.name.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}-reminder.ics`,
              icsReminder(a, today()),
              "text/calendar",
            )
          }
        >
          <CalendarPlus className="size-4" />
        </Button>
      )}
      <Button
        variant="ghost"
        size="icon"
        aria-label={`Edit ${a.name}`}
        onClick={() => {
          setEditId(a.id);
          setName(a.name);
          setType(a.type);
          setOpening(String(a.openingBalance));
          setMode(a.defaultMode ?? "expense");
          setInclude(a.includeInTotal !== false);
          setLender(a.lender ?? "");
          setStatementDay(a.statementDay ? String(a.statementDay) : "");
          setDueDay(a.dueDay ? String(a.dueDay) : "");
          setSound(a.reminderSound ?? "chime");
        }}
      >
        <Pencil className="size-4" />
      </Button>
      <Button
        variant="ghost"
        size="icon"
        aria-label={`Delete ${a.name}`}
        onClick={async () => {
          if (data.transactions.some((t) => isTransactionForAccount(t, a.id))) {
            toast.error("This account has transactions. Delete or move them first.");
            return;
          }
          if (!(await ask({ title: `Delete account "${a.name}"?` }))) return;
          update((d) => ({ ...d, accounts: d.accounts.filter((x) => x.id !== a.id) }));
          toast("Account deleted");
        }}
      >
        <Trash2 className="size-4" />
      </Button>
    </>
  );

  const clear = () => {
    setEditId(null);
    setName("");
    setType("checking");
    setOpening("");
    setMode("expense");
    setInclude(true);
    setLender("");
    setStatementDay("");
    setDueDay("");
    setSound("chime");
  };
  const statementNum = Number(statementDay);
  const statementOk =
    type !== "credit" ||
    statementDay === "" ||
    (Number.isInteger(statementNum) && statementNum >= 1 && statementNum <= 31);
  const dueNum = Number(dueDay);
  const dueOk = dueDay === "" || (Number.isInteger(dueNum) && dueNum >= 1 && dueNum <= 31);
  const save = async () => {
    if (!name.trim() || !Number.isFinite(Number(opening)) || !dueOk || !statementOk) return;
    const trimmedName = name.trim();
    const existing = editId ? data.accounts.find((a) => a.id === editId) : undefined;
    if (
      existing &&
      existing.name !== trimmedName &&
      !(await ask({
        title: "Save changes?",
        description: `Rename account "${existing.name}" to "${trimmedName}"?`,
        action: "Save",
        destructive: false,
      }))
    ) {
      return;
    }
    const acc: Account = {
      id: editId ?? uid(),
      name: trimmedName,
      type,
      // Borrowed money is always owed, so store it as negative however it was typed.
      openingBalance: type === "payable" ? -Math.abs(Number(opening) || 0) : Number(opening) || 0,
      defaultMode,
      includeInTotal,
      ...(existing?.icon ? { icon: existing.icon } : {}),
      ...(type === "payable" && lender.trim() ? { lender: lender.trim() } : {}),
      ...(type === "credit" && statementDay ? { statementDay: statementNum } : {}),
      ...(dueDay ? { dueDay: dueNum, reminderSound: sound } : {}),
    };
    update((d) => ({
      ...d,
      accounts: editId ? d.accounts.map((a) => (a.id === editId ? acc : a)) : [...d.accounts, acc],
    }));
    toast.success(editId ? "Account updated" : "Account added");
    clear();
  };

  return (
    <>
      <PageTitle
        title="Accounts"
        sub="Opening balance is what the account held when you started tracking. Enter money owed (cards, loans) as a negative number."
      />
      <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
        <Panel>
          <div className="mb-3 flex items-center justify-end gap-2 text-sm">
            <Label
              htmlFor="acc-view"
              className={view === "list" ? "text-foreground" : "text-muted-foreground"}
            >
              List
            </Label>
            <Switch
              id="acc-view"
              aria-label="Grid view"
              checked={view === "grid"}
              onCheckedChange={(g) => setView(g ? "grid" : "list")}
            />
            <span className={view === "grid" ? "text-foreground" : "text-muted-foreground"}>
              Grid
            </span>
          </div>
          {data.accounts.length === 0 ? (
            <p className="text-sm text-muted-foreground">No accounts yet.</p>
          ) : view === "grid" ? (
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {data.accounts.map((a) => (
                <li key={a.id} className="relative rounded-lg border border-border bg-paper p-3">
                  <Link
                    to="/accounts/$accountId"
                    params={{ accountId: a.id }}
                    className="block min-w-0"
                  >
                    <span className="mb-2 flex size-9 items-center justify-center rounded-full bg-primary font-display text-lg text-primary-foreground">
                      {a.name.slice(0, 1).toUpperCase()}
                    </span>
                    <p className="truncate font-medium">{a.name}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {accountTypeLabel(a.type)}
                    </p>
                    <Amount value={accountBalance(data, a.id)} className="mt-1 block text-lg" />
                    {a.includeInTotal === false && (
                      <p className="text-xs text-muted-foreground">Excluded</p>
                    )}
                  </Link>
                  <div className="absolute right-1 top-1 flex">{actions(a)}</div>
                </li>
              ))}
            </ul>
          ) : (
            <ul className="divide-y divide-border">
              {data.accounts.map((a) => (
                <li
                  key={a.id}
                  className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 py-3"
                >
                  <Link to="/accounts/$accountId" params={{ accountId: a.id }} className="min-w-0">
                    <p className="truncate font-medium">{a.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {accountTypeLabel(a.type)} ·{" "}
                      {a.type === "person" ? (
                        (() => {
                          const bal = accountBalance(data, a.id);
                          return bal > 0
                            ? `net lent ${money(bal)}`
                            : bal < 0
                              ? `net borrowed ${money(-bal)}`
                              : "settled";
                        })()
                      ) : (
                        <>
                          opened at <span className="num">{a.openingBalance.toFixed(2)}</span>
                        </>
                      )}
                    </p>
                    {a.includeInTotal === false && (
                      <p className="text-xs text-muted-foreground">Excluded from totals</p>
                    )}
                  </Link>
                  <div className="flex items-center justify-end gap-1">
                    <Amount value={accountBalance(data, a.id)} className="mr-2 text-lg" />
                    {actions(a)}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel title={editId ? "Edit account" : "New account"}>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="acc-name">Name</Label>
              <Input
                id="acc-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Joint Checking"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="acc-type">Type</Label>
              <NativeSelect
                id="acc-type"
                value={type}
                onChange={(e) => setType(e.target.value as AccountType)}
              >
                {ACCOUNT_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </NativeSelect>
            </div>
            {type === "payable" && (
              <div className="space-y-1.5">
                <Label htmlFor="acc-lender">Borrowed from</Label>
                <Input
                  id="acc-lender"
                  value={lender}
                  onChange={(e) => setLender(e.target.value)}
                  placeholder="e.g. Mom, Alex"
                />
              </div>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="acc-open">
                {type === "payable" ? "Amount borrowed" : "Opening balance"}
              </Label>
              <Input
                id="acc-open"
                className="num"
                type="number"
                step="0.01"
                value={opening}
                onChange={(e) => setOpening(e.target.value)}
                placeholder="0.00"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="acc-mode">Default mode</Label>
              <NativeSelect
                id="acc-mode"
                value={defaultMode}
                onChange={(e) => setMode(e.target.value as "income" | "expense")}
              >
                <option value="expense">Expense</option>
                <option value="income">Income</option>
              </NativeSelect>
            </div>
            {type === "credit" && (
              <div className="space-y-1.5">
                <Label htmlFor="acc-statement">Statement date (day of month, optional)</Label>
                <Input
                  id="acc-statement"
                  className="num"
                  type="number"
                  min="1"
                  max="31"
                  value={statementDay}
                  onChange={(e) => setStatementDay(e.target.value)}
                  placeholder="Day of month, e.g. 5"
                />
                {!statementOk && <p className="text-xs text-loss">Enter a day from 1 to 31.</p>}
              </div>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="acc-due">
                {type === "credit"
                  ? "Due date (day of month, optional)"
                  : "Payment due day (optional)"}
              </Label>
              <Input
                id="acc-due"
                className="num"
                type="number"
                min="1"
                max="31"
                value={dueDay}
                onChange={(e) => setDueDay(e.target.value)}
                placeholder="Day of month, e.g. 15"
              />
              {!dueOk && <p className="text-xs text-loss">Enter a day from 1 to 31.</p>}
            </div>
            {dueDay && dueOk && (
              <div className="space-y-1.5">
                <Label htmlFor="acc-sound">Reminder sound</Label>
                <div className="flex gap-2">
                  <NativeSelect
                    id="acc-sound"
                    value={sound}
                    onChange={(e) => setSound(e.target.value as ReminderSound)}
                  >
                    {SOUNDS.map((x) => (
                      <option key={x.value} value={x.value}>
                        {x.label}
                      </option>
                    ))}
                  </NativeSelect>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    aria-label="Preview sound"
                    disabled={sound === "none"}
                    onClick={() => playSound(sound)}
                  >
                    <Volume2 className="size-4" />
                  </Button>
                </div>
                <p className="text-xs text-muted-foreground">
                  Plays on the Dashboard when a payment is 3 days away. After saving, use the
                  calendar button on the account to add a repeating reminder to your iPhone
                  Calendar.
                </p>
              </div>
            )}
            <div className="flex items-center justify-between">
              <Label htmlFor="acc-include">Include in Total</Label>
              <Switch id="acc-include" checked={includeInTotal} onCheckedChange={setInclude} />
            </div>
            <div className="flex gap-2">
              <Button
                onClick={() => void save()}
                disabled={
                  !name.trim() || !Number.isFinite(Number(opening)) || !dueOk || !statementOk
                }
              >
                {editId ? "Save" : "Add account"}
              </Button>
              {editId && (
                <Button variant="outline" onClick={clear}>
                  Cancel
                </Button>
              )}
            </div>
          </div>
        </Panel>
      </div>
      <Panel title="Lent / Borrow — Person Accounts" className="mt-6">
        {personAccounts.length === 0 && legacyByBorrower.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Nothing lent or borrowed yet. Create a "Person (Lent / Borrowed)" account or record a
            Lent / Borrow transaction to track balances by person.
          </p>
        ) : (
          <ul className="divide-y divide-border" data-testid="person-lent-borrow-list">
            {personAccounts.map((p) => {
              const bal = accountBalance(data, p.id);
              const txCount = data.transactions.filter((t) =>
                isTransactionForAccount(t, p.id),
              ).length;
              const statusLabel = bal > 0 ? "Net lent" : bal < 0 ? "Net borrowed" : "Settled";
              return (
                <li key={p.id}>
                  <Link
                    to="/accounts/$accountId"
                    params={{ accountId: p.id }}
                    className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-md px-1 py-3 transition-colors hover:bg-muted/50"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium">{p.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {statusLabel} · {txCount} transaction{txCount === 1 ? "" : "s"}
                      </p>
                    </div>
                    <Amount value={bal} className="text-lg font-medium" />
                  </Link>
                </li>
              );
            })}
            {legacyByBorrower.map(([borrowerName, list]) => {
              const pendingCents = list.reduce(
                (sum, l) => sum + cents(lentRemaining(data, l.id)),
                0,
              );
              const pending = pendingCents / 100;
              const firstPending = list.find((l) => lentRemaining(data, l.id) > 0);
              return (
                <li
                  key={`legacy-${borrowerName}`}
                  className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 py-3"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium">{borrowerName}</p>
                    <p className="text-xs text-muted-foreground">
                      Legacy lent · {list.length} transaction{list.length === 1 ? "" : "s"}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className={`num font-medium ${pending > 0 ? "" : "text-gain"}`}>
                      {pending > 0 ? money(pending) : "Settled"}
                    </span>
                    {firstPending && (
                      <Button variant="outline" size="sm" onClick={() => setCollect(firstPending)}>
                        Collect
                      </Button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Panel>
      <CollectionDialog loan={collect} onClose={() => setCollect(null)} />
      <Panel title="Money Borrowed / To Pay Back" className="mt-6">
        {payables.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Nothing borrowed. Add an account with the type "Borrowed / Loan Payable" when someone
            lends you money.
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {payables.map((p) => {
              const owed = payableOwed(data, p.id);
              const paid = paybacks(data, p.id);
              return (
                <li key={p.id} className="py-3">
                  <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
                    <div className="min-w-0">
                      <p className="truncate font-medium">{p.lender || p.name}</p>
                      <p className="text-xs text-muted-foreground">
                        borrowed <span className="num">{money(-p.openingBalance)}</span> · paid back{" "}
                        <span className="num">{money(paid.reduce((s, t) => s + t.amount, 0))}</span>
                        {p.dueDay ? ` · next due ${nextDueDate(p.dueDay, today())}` : ""}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className={`num font-medium ${owed > 0 ? "text-loss" : "text-gain"}`}>
                        {owed > 0 ? money(owed) : "Paid off"}
                      </span>
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={owed <= 0}
                        onClick={() => setPayback(p)}
                      >
                        Record Payback
                      </Button>
                    </div>
                  </div>
                  {paid.length > 0 && (
                    <ul className="mt-2 space-y-0.5 border-l-2 border-border pl-3 text-xs text-muted-foreground">
                      {paid.map((t) => (
                        <li key={t.id}>
                          <span className="num">{t.date}</span> ·{" "}
                          <span className="num">{money(t.amount)}</span> from{" "}
                          {data.accounts.find((a) => a.id === t.accountId)?.name ??
                            "Deleted account"}
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Panel>
      <PaybackDialog payable={payback} onClose={() => setPayback(null)} />
    </>
  );
}
