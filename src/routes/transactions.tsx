import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { HandCoins, Pencil, Plus, Trash2, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Amount, PageTitle, Panel } from "@/components/finance/AppShell";
import { NativeSelect } from "@/components/finance/NativeSelect";
import { TransactionDialog } from "@/components/finance/TransactionForm";
import { QuickReturnDialog, type QuickReturn } from "@/components/finance/QuickReturnDialog";
import {
  allTags,
  categoryLabel,
  filterTransactions,
  KIND_LABEL,
  LENT_CATEGORY_ID,
  money,
  returnedAmount,
  signed,
  type Transaction,
} from "@/lib/finance";
import { useFinance } from "@/lib/finance-store";
import { useConfirm } from "@/components/finance/ConfirmDialog";

const str = (v: unknown) => (typeof v === "string" ? v : "");

export const Route = createFileRoute("/transactions")({
  validateSearch: (s: Record<string, unknown>) => ({
    account: str(s["account"]),
    category: str(s["category"]),
    tag: str(s["tag"]),
  }),
  head: () => ({
    meta: [
      { title: "Transactions — Ledgerly" },
      {
        name: "description",
        content: "A filterable ledger of every transaction, with split categories and tags.",
      },
      { property: "og:title", content: "Transactions — Ledgerly" },
      {
        property: "og:description",
        content: "A filterable ledger of every transaction, with split categories and tags.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Ledger,
});

function Ledger() {
  const { data, update } = useFinance();
  const ask = useConfirm();
  const f = Route.useSearch();
  const navigate = Route.useNavigate();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Transaction | undefined>();
  const [expanded, setExpanded] = useState<string | null>(null);
  const [quick, setQuick] = useState<QuickReturn | null>(null);
  const txs = filterTransactions(data, f);
  const setF = (patch: Partial<typeof f>) =>
    navigate({ to: ".", search: (prev) => ({ ...prev, ...patch }) });

  const accountName = (id?: string) =>
    data.accounts.find((a) => a.id === id)?.name ?? "Deleted account";

  return (
    <>
      <PageTitle
        title="Transactions"
        sub={`${txs.length} of ${data.transactions.length} shown`}
        action={
          <Button
            onClick={() => {
              setEditing(undefined);
              setOpen(true);
            }}
            disabled={!data.accounts.length}
          >
            <Plus className="size-4" /> Add transaction
          </Button>
        }
      />
      <Panel className="mb-4">
        <div className="grid gap-3 sm:grid-cols-3">
          <NativeSelect
            aria-label="Filter by account"
            value={f.account}
            onChange={(e) => setF({ account: e.target.value })}
          >
            <option value="">All accounts</option>
            {data.accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </NativeSelect>
          <NativeSelect
            aria-label="Filter by category"
            value={f.category}
            onChange={(e) => setF({ category: e.target.value })}
          >
            <option value="">All categories</option>
            {data.categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
            <option value={LENT_CATEGORY_ID}>Lent</option>
          </NativeSelect>
          <NativeSelect
            aria-label="Filter by tag"
            value={f.tag}
            onChange={(e) => setF({ tag: e.target.value })}
          >
            <option value="">All tags</option>
            {allTags(data).map((t) => (
              <option key={t} value={t}>
                #{t}
              </option>
            ))}
          </NativeSelect>
        </div>
      </Panel>

      <Panel>
        {txs.length === 0 ? (
          <p className="text-sm text-muted-foreground">No transactions match.</p>
        ) : (
          <ul className="divide-y divide-border">
            {txs.map((t) => {
              const debt = data.debts.find((d) => d.id === t.debtId);
              const personAcc = t.personAccountId
                ? data.accounts.find((a) => a.id === t.personAccountId)
                : undefined;
              const categoryText =
                t.splits.length > 0
                  ? t.splits.map((s) => categoryLabel(data, s)).join(", ")
                  : KIND_LABEL[t.kind];
              const accountSummary =
                t.kind === "transfer"
                  ? `${accountName(t.accountId)} → ${accountName(t.toAccountId)}`
                  : personAcc
                    ? `${accountName(t.accountId)} · ${personAcc.name}`
                    : accountName(t.accountId);
              const commentText = t.comment?.trim() || t.description;
              const isOpen = expanded === t.id;

              return (
                <li key={t.id} className="py-3">
                  <div
                    className="grid cursor-pointer grid-cols-[minmax(0,1fr)_auto] items-center gap-4"
                    role="button"
                    tabIndex={0}
                    aria-expanded={isOpen}
                    aria-label={`Details for ${t.description}`}
                    onClick={() => setExpanded(isOpen ? null : t.id)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        setExpanded(isOpen ? null : t.id);
                      }
                    }}
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-baseline gap-x-2 text-xs text-muted-foreground">
                        <span className="num">{t.date}</span>
                        <span>·</span>
                        <span className="truncate">{accountSummary}</span>
                        <span>·</span>
                        <span className="truncate">{categoryText}</span>
                      </div>
                      <p className="mt-0.5 truncate font-medium text-foreground">{commentText}</p>
                    </div>
                    <Amount
                      value={signed(t)}
                      className={`text-right font-medium ${t.kind === "income" ? "text-gain" : ""}`}
                    />
                  </div>
                  {isOpen && (
                    <div className="mt-3 space-y-3 rounded-md bg-muted p-3 text-sm">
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
                        {(personAcc || t.borrower) && (
                          <div>
                            <dt className="text-muted-foreground">Person</dt>
                            <dd className="font-medium text-foreground">
                              {personAcc?.name ?? t.borrower}
                            </dd>
                          </div>
                        )}
                        {t.purpose && (
                          <div>
                            <dt className="text-muted-foreground">Purpose</dt>
                            <dd className="font-medium text-foreground">{t.purpose}</dd>
                          </div>
                        )}
                        {debt && (
                          <div>
                            <dt className="text-muted-foreground">Linked debt</dt>
                            <dd className="font-medium text-foreground">{debt.name}</dd>
                          </div>
                        )}
                      </dl>
                      {t.splits.length > 1 && (
                        <div className="space-y-1 border-t border-border/60 pt-2 text-xs">
                          <p className="text-muted-foreground">Splits</p>
                          <ul className="space-y-1">
                            {t.splits.map((s, idx) => (
                              <li key={idx} className="flex justify-between gap-2">
                                <span>{categoryLabel(data, s)}</span>
                                <span className="num">{money(s.amount)}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                      {(t.tags.length > 0 ||
                        t.direction ||
                        t.includeInTotal === false ||
                        t.originalExpenseId) && (
                        <div className="flex flex-wrap gap-1">
                          {t.direction && (
                            <Badge variant="outline">
                              {t.direction === "credit" ? "Credit (+)" : "Debit (-)"}
                            </Badge>
                          )}
                          {t.includeInTotal === false && <Badge variant="outline">Excluded</Badge>}
                          {t.originalExpenseId && (
                            <Badge variant="outline">
                              Linked:{" "}
                              {data.transactions.find((x) => x.id === t.originalExpenseId)
                                ?.description ?? "Deleted expense"}
                            </Badge>
                          )}
                          {t.lentId && (
                            <Badge variant="outline">
                              Linked:{" "}
                              {data.transactions.find((x) => x.id === t.lentId)?.description ??
                                "Deleted loan"}
                            </Badge>
                          )}
                          {t.tags.map((g) => (
                            <Button
                              key={g}
                              type="button"
                              variant="ghost"
                              size="sm"
                              className="h-auto p-0"
                              onClick={() => setF({ tag: g })}
                            >
                              <Badge variant="outline">#{g}</Badge>
                            </Button>
                          ))}
                        </div>
                      )}
                      {t.kind === "expense" && returnedAmount(data, t.id) > 0 && (
                        <p className="text-xs text-muted-foreground">
                          Returned so far:{" "}
                          <span className="num">{money(returnedAmount(data, t.id))}</span>
                        </p>
                      )}
                      <div className="flex flex-wrap items-center gap-2 border-t border-border/60 pt-2">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setEditing(t);
                            setOpen(true);
                          }}
                        >
                          <Pencil className="size-3.5" /> Edit
                        </Button>
                        {t.kind === "expense" && (
                          <>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => setQuick({ expense: t, kind: "refund" })}
                            >
                              <Undo2 className="size-3.5" /> Mark as Refund
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => setQuick({ expense: t, kind: "reimbursement" })}
                            >
                              <HandCoins className="size-3.5" /> Record Reimbursement
                            </Button>
                          </>
                        )}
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
                            setExpanded(null);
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
      <QuickReturnDialog value={quick} onClose={() => setQuick(null)} />
      <TransactionDialog open={open} onOpenChange={setOpen} initial={editing} />
    </>
  );
}
