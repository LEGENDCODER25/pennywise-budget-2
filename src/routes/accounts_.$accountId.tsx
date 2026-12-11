import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { ArrowLeft, Calendar, Lock, Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Amount, PageTitle, Panel } from "@/components/finance/AppShell";
import { CollectionDialog } from "@/components/finance/CollectionDialog";
import { useConfirm } from "@/components/finance/ConfirmDialog";
import { PinDialog } from "@/components/finance/PinDialog";
import { TransactionDialog } from "@/components/finance/TransactionForm";
import {
  accountBalance,
  accountEffect,
  accountTypeLabel,
  categoryLabel,
  daysBetween,
  isTransactionForAccount,
  KIND_LABEL,
  lentRemaining,
  money,
  nextDueDate,
  txLentAmount,
  updateAccountOpeningBalance,
  type Transaction,
} from "@/lib/finance";
import { today, useFinance } from "@/lib/finance-store";

export const Route = createFileRoute("/accounts_/$accountId")({
  head: () => ({
    meta: [
      { title: "Account ledger — Ledgerly" },
      { name: "description", content: "Every transaction for one account." },
      { property: "og:title", content: "Account ledger — Ledgerly" },
      { property: "og:description", content: "Every transaction for one account." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: AccountLedger,
});

function formatUpcomingDay(day: number, now: string): string {
  const date = nextDueDate(day, now);
  const diff = daysBetween(now, date);
  const when = diff === 0 ? "today" : diff === 1 ? "tomorrow" : `in ${diff} days`;
  return `Day ${day} · next ${date} (${when})`;
}

function AccountLedger() {
  const { accountId } = Route.useParams();
  const { data, update } = useFinance();
  const ask = useConfirm();
  const [pinOpen, setPinOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [openingInput, setOpeningInput] = useState("");
  const [expandedTxId, setExpandedTxId] = useState<string | null>(null);
  const [editingTx, setEditingTx] = useState<Transaction | undefined>();
  const [txDialogOpen, setTxDialogOpen] = useState(false);
  const [collectTx, setCollectTx] = useState<Transaction | null>(null);
  const [collectAllOpen, setCollectAllOpen] = useState(false);

  const acc = data.accounts.find((a) => a.id === accountId);
  const back = (
    <Link to="/accounts" className="mb-4 inline-flex items-center gap-1 text-sm text-primary">
      <ArrowLeft className="size-4" /> Accounts
    </Link>
  );
  if (!acc)
    return (
      <>
        {back}
        <p className="text-sm text-muted-foreground">This account doesn't exist anymore.</p>
      </>
    );

  const now = today();
  const currentBalance = accountBalance(data, acc.id);
  const txs = data.transactions
    .filter((t) => isTransactionForAccount(t, acc.id))
    .sort((a, b) => b.date.localeCompare(a.date));
  const name = (id?: string) => data.accounts.find((a) => a.id === id)?.name ?? "Deleted account";

  const parsedOpening = Number(openingInput);
  const openingValid = openingInput.trim() !== "" && Number.isFinite(parsedOpening);
  const previewBalance = openingValid
    ? accountBalance(updateAccountOpeningBalance(data, acc.id, parsedOpening), acc.id)
    : currentBalance;

  const saveOpeningBalance = () => {
    if (!openingValid) return;
    update((d) => updateAccountOpeningBalance(d, acc.id, parsedOpening));
    toast.success("Opening balance updated and current balance recalculated.");
    setEditOpen(false);
  };

  const personStatus =
    acc.type === "person"
      ? currentBalance > 0
        ? `Net lent to ${acc.name}`
        : currentBalance < 0
          ? `Net borrowed from ${acc.name}`
          : "Settled"
      : null;

  return (
    <>
      {back}
      <PageTitle
        title={acc.name}
        sub={`${accountTypeLabel(acc.type)}${personStatus ? ` · ${personStatus}` : ""} · ${txs.length} transaction${txs.length === 1 ? "" : "s"}`}
        action={
          <div className="flex flex-wrap items-center gap-3">
            {acc.type === "person" && (
              <Button
                type="button"
                size="sm"
                disabled={currentBalance <= 0}
                onClick={() => setCollectAllOpen(true)}
              >
                Collect All
              </Button>
            )}
            <Amount value={currentBalance} className="text-2xl font-medium" />
          </div>
        }
      />
      <div className="mb-6 grid gap-4 md:grid-cols-2">
        <Panel className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs uppercase tracking-wider text-muted-foreground">
              Opening balance
            </p>
            <p className="mt-1 text-lg font-medium">
              <Amount value={acc.openingBalance} />
            </p>
          </div>
          <Button type="button" variant="outline" size="sm" onClick={() => setPinOpen(true)}>
            <Lock className="size-3.5" /> Edit opening balance
          </Button>
        </Panel>
        {acc.type === "credit" && (
          <Panel>
            <div className="mb-2 flex items-center gap-1.5 text-xs uppercase tracking-wider text-muted-foreground">
              <Calendar className="size-3.5" /> Credit card cycle dates
            </div>
            <dl className="space-y-1 text-sm">
              <div className="flex flex-wrap justify-between gap-2">
                <dt className="text-muted-foreground">Statement date</dt>
                <dd className="num font-medium">
                  {acc.statementDay ? formatUpcomingDay(acc.statementDay, now) : "Not set"}
                </dd>
              </div>
              <div className="flex flex-wrap justify-between gap-2">
                <dt className="text-muted-foreground">Due date</dt>
                <dd className="num font-medium">
                  {acc.dueDay ? formatUpcomingDay(acc.dueDay, now) : "Not set"}
                </dd>
              </div>
            </dl>
          </Panel>
        )}
      </div>
      <Panel>
        {txs.length === 0 ? (
          <p className="text-sm text-muted-foreground">No transactions in this account yet.</p>
        ) : (
          <ul className="divide-y divide-border">
            {txs.map((t) => {
              const isOpen = expandedTxId === t.id;
              const categoryText =
                t.splits.length > 0
                  ? t.splits.map((s) => categoryLabel(data, s)).join(", ")
                  : KIND_LABEL[t.kind];
              const rowAccount =
                t.kind === "transfer"
                  ? t.toAccountId === acc.id
                    ? `${name(t.accountId)} → ${acc.name}`
                    : `${acc.name} → ${name(t.toAccountId)}`
                  : acc.type === "person" && t.accountId !== acc.id
                    ? name(t.accountId)
                    : acc.name;
              const commentText = t.comment?.trim() || t.description;
              const lentBase = acc.type === "person" ? txLentAmount(t, acc.id) : 0;
              const lentLeft = lentBase > 0 ? lentRemaining(data, t.id, acc.id) : 0;
              const linkedOriginal = t.lentId
                ? data.transactions.find((x) => x.id === t.lentId)
                : undefined;
              return (
                <li key={t.id} className="py-3">
                  <div
                    className="grid cursor-pointer grid-cols-[minmax(0,1fr)_auto] items-center gap-4"
                    role="button"
                    tabIndex={0}
                    aria-expanded={isOpen}
                    onClick={() => setExpandedTxId(isOpen ? null : t.id)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        setExpandedTxId(isOpen ? null : t.id);
                      }
                    }}
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-baseline gap-x-2 text-xs text-muted-foreground">
                        <span className="num shrink-0">{t.date}</span>
                        <span>·</span>
                        <span className="truncate">{rowAccount}</span>
                        <span>·</span>
                        <span className="truncate">{categoryText}</span>
                        {lentBase > 0 && (
                          <>
                            <span>·</span>
                            <span className={`num ${lentLeft > 0 ? "" : "text-gain"}`}>
                              {lentLeft > 0 ? `${money(lentLeft)} to collect` : "Collected"}
                            </span>
                          </>
                        )}
                      </div>
                      <p className="mt-0.5 truncate font-medium">{commentText}</p>
                    </div>
                    <div className="flex items-center justify-end gap-2">
                      {lentBase > 0 && lentLeft > 0 && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={(e) => {
                            e.stopPropagation();
                            setCollectTx(t);
                          }}
                        >
                          Collect
                        </Button>
                      )}
                      <Amount value={accountEffect(t, acc.id)} className="text-right font-medium" />
                    </div>
                  </div>
                  {isOpen && (
                    <div className="mt-3 space-y-2 rounded-md bg-muted p-3 text-sm">
                      <dl className="grid gap-2 text-xs sm:grid-cols-2">
                        <div>
                          <dt className="text-muted-foreground">Description</dt>
                          <dd className="font-medium text-foreground">{t.description}</dd>
                        </div>
                        <div>
                          <dt className="text-muted-foreground">Type</dt>
                          <dd className="font-medium text-foreground">{KIND_LABEL[t.kind]}</dd>
                        </div>
                        {t.comment && (
                          <div className="sm:col-span-2">
                            <dt className="text-muted-foreground">Comment</dt>
                            <dd className="font-medium text-foreground">{t.comment}</dd>
                          </div>
                        )}
                        {t.purpose && (
                          <div>
                            <dt className="text-muted-foreground">Purpose</dt>
                            <dd className="font-medium text-foreground">{t.purpose}</dd>
                          </div>
                        )}
                        {t.borrower && (
                          <div>
                            <dt className="text-muted-foreground">Person</dt>
                            <dd className="font-medium text-foreground">{t.borrower}</dd>
                          </div>
                        )}
                        {t.lentId && (
                          <div className="sm:col-span-2">
                            <dt className="text-muted-foreground">Linked original transaction</dt>
                            <dd className="font-medium text-foreground">
                              {linkedOriginal
                                ? `${linkedOriginal.date} · ${linkedOriginal.description} (${money(linkedOriginal.amount)})`
                                : "Deleted transaction"}
                            </dd>
                          </div>
                        )}
                      </dl>
                      {(t.tags.length > 0 || t.includeInTotal === false) && (
                        <div className="flex flex-wrap gap-1">
                          {t.includeInTotal === false && <Badge variant="outline">Excluded</Badge>}
                          {t.tags.map((g) => (
                            <Badge key={g} variant="outline">
                              #{g}
                            </Badge>
                          ))}
                        </div>
                      )}
                      <div className="flex flex-wrap gap-2 border-t border-border/60 pt-2">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setEditingTx(t);
                            setTxDialogOpen(true);
                          }}
                        >
                          <Pencil className="size-3.5" /> Edit
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          className="text-destructive"
                          onClick={async () => {
                            if (!(await ask({ title: `Delete "${t.description}"?` }))) return;
                            update((d) => ({
                              ...d,
                              transactions: d.transactions.filter((x) => x.id !== t.id),
                            }));
                            setExpandedTxId(null);
                            toast("Transaction deleted");
                          }}
                        >
                          <Trash2 className="size-3.5" /> Delete
                        </Button>
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Panel>
      <CollectionDialog
        loan={collectTx}
        personAccount={acc.type === "person" ? acc : null}
        collectAll={collectAllOpen ? acc : null}
        onClose={() => {
          setCollectTx(null);
          setCollectAllOpen(false);
        }}
      />
      <TransactionDialog open={txDialogOpen} onOpenChange={setTxDialogOpen} initial={editingTx} />
      <PinDialog
        open={pinOpen}
        onOpenChange={setPinOpen}
        title="Unlock opening balance"
        description="Enter your 4-digit Trash Bin PIN to adjust this account's opening balance."
        onVerified={() => {
          setOpeningInput(String(acc.openingBalance));
          setEditOpen(true);
        }}
      />
      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle className="font-display text-xl">Adjust opening balance</DialogTitle>
            <DialogDescription>
              Update the original opening balance for {acc.name}. Your current balance updates
              automatically.
            </DialogDescription>
          </DialogHeader>
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              saveOpeningBalance();
            }}
          >
            <div className="space-y-1.5">
              <Label htmlFor="edit-opening-balance">
                {acc.type === "payable" ? "Original amount borrowed" : "Opening balance"}
              </Label>
              <Input
                id="edit-opening-balance"
                type="number"
                step="0.01"
                className="num"
                autoFocus
                value={openingInput}
                onChange={(e) => setOpeningInput(e.target.value)}
              />
              {acc.type === "credit" || acc.type === "loan" ? (
                <p className="text-xs text-muted-foreground">
                  Enter money owed as a negative number (e.g. -500).
                </p>
              ) : null}
            </div>
            <div className="rounded-md bg-muted px-3 py-2 text-sm">
              <div className="flex justify-between gap-2">
                <span className="text-muted-foreground">Current balance</span>
                <span className="num font-medium">{money(currentBalance)}</span>
              </div>
              <div className="mt-1 flex justify-between gap-2">
                <span className="text-muted-foreground">New balance</span>
                <span className="num font-semibold">{money(previewBalance)}</span>
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setEditOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={!openingValid}>
                Save balance
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
