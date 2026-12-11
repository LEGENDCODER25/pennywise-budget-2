import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  accountBalance,
  LENT_CATEGORY_ID,
  money,
  splitRemaining,
  uid,
  validateSplits,
  validateTransfer,
  advance,
  type Account,
  type Frequency,
  type Recurring,
  TX_TYPES,
  KIND_LABEL,
  isUncategorized,
  type Split,
  type Transaction,
  type TxKind,
} from "@/lib/finance";
import { useFinance } from "@/lib/finance-store";
import { NativeSelect } from "./NativeSelect";

const parseTags = (s: string) => [
  ...new Set(
    s
      .split(",")
      .map((t) => t.trim().toLowerCase())
      .filter(Boolean),
  ),
];

interface Row {
  key: string;
  categoryId: string;
  subcategoryId: string;
  personAccountId: string;
  amount: string;
  tags: string;
}

export function TransactionDialog({
  open,
  onOpenChange,
  initial,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  initial?: Transaction | undefined;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">
            {initial ? "Edit transaction" : "New transaction"}
          </DialogTitle>
        </DialogHeader>
        <TxForm initial={initial} onDone={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}

function TxForm({ initial, onDone }: { initial?: Transaction | undefined; onDone: () => void }) {
  const { data, update } = useFinance();
  const [accountId, setAccountId] = useState(initial?.accountId ?? data.accounts[0]?.id ?? "");
  const [date, setDate] = useState(initial?.date ?? new Date().toISOString().slice(0, 10));
  const [description, setDescription] = useState(initial?.description ?? "");
  const [kind, setKind] = useState<TxKind>(
    initial?.kind ?? data.accounts[0]?.defaultMode ?? "expense",
  );
  const [amount, setAmount] = useState(initial ? String(initial.amount) : "");
  const [tags, setTags] = useState(initial?.tags.join(", ") ?? "");
  const [debtId, setDebtId] = useState(initial?.debtId ?? "");
  const [toAccountId, setToAccount] = useState(initial?.toAccountId ?? "");
  const [originalExpenseId, setOriginalExpense] = useState(initial?.originalExpenseId ?? "");
  const [direction, setDirection] = useState<"" | "credit" | "debit">(initial?.direction ?? "");
  const [includeInTotal, setInclude] = useState(initial?.includeInTotal !== false);
  const [borrower, setBorrower] = useState(initial?.borrower ?? "");
  const [personAccountId, setPersonAccountId] = useState(initial?.personAccountId ?? "");
  const [addingPerson, setAddingPerson] = useState(false);
  const [newPersonName, setNewPersonName] = useState("");
  const [purpose, setPurpose] = useState(initial?.purpose ?? "");
  const [comment, setComment] = useState(initial?.comment ?? "");
  const [repeat, setRepeat] = useState<"" | Frequency>("");
  const isTransfer = kind === "transfer";
  const isPersonTx = kind === "lent" || kind === "borrow";
  const noCats = isUncategorized(kind);
  const isReturn = kind === "refund" || kind === "reimbursement";
  const personAccounts = data.accounts.filter((a) => a.type === "person" || a.type === "payable");
  const selectedPerson = personAccounts.find((a) => a.id === personAccountId);
  const selectedPersonNet = selectedPerson ? accountBalance(data, selectedPerson.id) : 0;
  const mainAccounts = isPersonTx
    ? data.accounts.filter((a) => a.type !== "person" || a.id === accountId)
    : data.accounts;
  const [addingRowPersonKey, setAddingRowPersonKey] = useState<string | null>(null);
  const [newRowPersonName, setNewRowPersonName] = useState("");
  const [split, setSplit] = useState((initial?.splits.length ?? 0) > 1);
  const toRow = (s?: Split): Row => ({
    key: uid(),
    categoryId: s?.categoryId ?? "",
    subcategoryId: s?.subcategoryId ?? "",
    personAccountId: s?.personAccountId ?? "",
    amount: s ? String(s.amount) : "",
    tags: s?.tags?.join(", ") ?? "",
  });
  const [rows, setRows] = useState<Row[]>(
    initial?.splits.length ? initial.splits.map(toRow) : [toRow()],
  );

  const total = Number(amount) || 0;
  const effectiveRows = split ? rows : rows.slice(0, 1);
  const splits: Split[] = effectiveRows.map((r) => ({
    categoryId: r.categoryId,
    ...(r.categoryId !== LENT_CATEGORY_ID && r.subcategoryId
      ? { subcategoryId: r.subcategoryId }
      : {}),
    ...(r.categoryId === LENT_CATEGORY_ID && r.personAccountId
      ? { personAccountId: r.personAccountId }
      : {}),
    amount: split ? Number(r.amount) || 0 : total,
    ...(parseTags(r.tags).length ? { tags: parseTags(r.tags) } : {}),
  }));
  const personLabel = selectedPerson?.name ?? borrower.trim();
  const splitError = isTransfer
    ? validateTransfer(data, accountId, toAccountId, total)
    : isPersonTx && !personLabel
      ? "Choose or add a person."
      : noCats
        ? total > 0
          ? null
          : "Enter a total amount greater than zero."
        : validateSplits(total, splits);
  const error = !accountId
    ? "Add an account first."
    : !date
      ? "Choose a date."
      : !Number.isFinite(total)
        ? "Enter a valid amount."
        : !description.trim()
          ? "Add a description."
          : !noCats && split && rows.length < 2
            ? "A split needs at least two lines."
            : splitError;
  const remaining = splitRemaining(total, splits);

  const setRow = (key: string, patch: Partial<Row>) =>
    setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  const toggleSplit = (on: boolean) => {
    setSplit(on);
    if (on) {
      setRows((rs) => {
        const first = { ...(rs[0] ?? toRow()), amount: rs[0]?.amount || amount };
        return rs.length >= 2 ? rs : [first, toRow()];
      });
    }
  };

  const createPersonAccount = () => {
    const trimmed = newPersonName.trim();
    if (!trimmed) return;
    const existing = personAccounts.find((a) => a.name.toLowerCase() === trimmed.toLowerCase());
    if (existing) {
      setPersonAccountId(existing.id);
      setBorrower(existing.name);
      setNewPersonName("");
      setAddingPerson(false);
      toast(`Selected ${existing.name}`);
      return;
    }
    const created: Account = {
      id: uid(),
      name: trimmed,
      type: "person",
      openingBalance: 0,
      includeInTotal: true,
    };
    update((d) => ({ ...d, accounts: [...d.accounts, created] }));
    setPersonAccountId(created.id);
    setBorrower(created.name);
    setNewPersonName("");
    setAddingPerson(false);
    toast.success(`Added person account "${created.name}"`);
  };

  const createRowPersonAccount = (rowKey: string) => {
    const trimmed = newRowPersonName.trim();
    if (!trimmed) return;
    const existing = personAccounts.find((a) => a.name.toLowerCase() === trimmed.toLowerCase());
    if (existing) {
      setRow(rowKey, { personAccountId: existing.id });
      setNewRowPersonName("");
      setAddingRowPersonKey(null);
      toast(`Selected ${existing.name}`);
      return;
    }
    const created: Account = {
      id: uid(),
      name: trimmed,
      type: "person",
      openingBalance: 0,
      includeInTotal: true,
    };
    update((d) => ({ ...d, accounts: [...d.accounts, created] }));
    setRow(rowKey, { personAccountId: created.id });
    setNewRowPersonName("");
    setAddingRowPersonKey(null);
    toast.success(`Added person account "${created.name}"`);
  };

  const save = () => {
    if (error) return;
    const tx: Transaction = {
      id: initial?.id ?? uid(),
      accountId,
      date,
      description: description.trim(),
      kind,
      amount: total,
      splits: noCats ? [] : splits,
      includeInTotal,
      ...(isTransfer ? { toAccountId } : !noCats && direction ? { direction } : {}),
      ...(isPersonTx && selectedPerson ? { personAccountId: selectedPerson.id } : {}),
      ...(noCats && !isTransfer && personLabel ? { borrower: personLabel } : {}),
      ...(kind === "collection" && initial?.personAccountId
        ? { personAccountId: initial.personAccountId }
        : {}),
      ...(kind === "collection" && initial?.lentId ? { lentId: initial.lentId } : {}),
      ...(isReturn && originalExpenseId ? { originalExpenseId } : {}),
      ...(purpose ? { purpose } : {}),
      ...(comment.trim() ? { comment: comment.trim() } : {}),
      tags: [
        ...new Set([...parseTags(tags), ...(noCats ? [] : splits.flatMap((s) => s.tags ?? []))]),
      ],
      ...(kind === "expense" && debtId ? { debtId } : {}),
    };
    const rule: Recurring | null =
      !initial && repeat
        ? (() => {
            const { id: _i, date: _d, ...template } = tx;
            return { id: uid(), frequency: repeat, nextDate: advance(date, repeat), template };
          })()
        : null;
    if (rule) tx.recurringId = rule.id;
    update((d) => ({
      ...d,
      recurring: rule ? [...d.recurring, rule] : d.recurring,
      transactions: initial
        ? d.transactions.map((t) => (t.id === tx.id ? tx : t))
        : [...d.transactions, tx],
    }));
    toast.success(initial ? "Transaction updated" : "Transaction added");
    onDone();
  };

  return (
    <div className="space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="tx-type">Transaction type</Label>
        <NativeSelect id="tx-type" value={kind} onChange={(e) => setKind(e.target.value as TxKind)}>
          {(initial && !TX_TYPES.includes(initial.kind)
            ? [...TX_TYPES, initial.kind]
            : TX_TYPES
          ).map((k) => (
            <option key={k} value={k}>
              {KIND_LABEL[k]}
            </option>
          ))}
        </NativeSelect>
      </div>
      {!noCats && (
        <div className="space-y-1.5">
          <Label>Direction override</Label>
          <div className="grid grid-cols-3 gap-1 rounded-md bg-muted p-1">
            {(["", "credit", "debit"] as const).map((d) => (
              <Button
                key={d}
                type="button"
                size="sm"
                variant={direction === d ? "secondary" : "ghost"}
                aria-pressed={direction === d}
                onClick={() => setDirection(d)}
              >
                {d === "" ? "Default" : d === "credit" ? "Credit (+)" : "Debit (-)"}
              </Button>
            ))}
          </div>
        </div>
      )}
      <div className="flex items-center justify-between">
        <Label htmlFor="tx-include">Include in Total</Label>
        <Switch id="tx-include" checked={includeInTotal} onCheckedChange={setInclude} />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="tx-account">
            {isTransfer ? "From Account" : kind === "borrow" ? "Receiving Account" : "Account"}
          </Label>
          <NativeSelect
            id="tx-account"
            value={accountId}
            onChange={(e) => {
              setAccountId(e.target.value);
              if (!initial && (kind === "income" || kind === "expense"))
                setKind(
                  data.accounts.find((a) => a.id === e.target.value)?.defaultMode ?? "expense",
                );
            }}
          >
            {mainAccounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </NativeSelect>
        </div>
        {isTransfer && (
          <div className="space-y-1.5">
            <Label htmlFor="tx-to">To Account</Label>
            <NativeSelect
              id="tx-to"
              value={toAccountId}
              onChange={(e) => setToAccount(e.target.value)}
            >
              <option value="">Choose account</option>
              {data.accounts
                .filter((a) => a.id !== accountId)
                .map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
            </NativeSelect>
          </div>
        )}
        {isPersonTx && (
          <div className="space-y-1.5">
            <Label htmlFor="tx-person">
              {kind === "lent" ? "Lent to person" : "Borrowed from person"}
            </Label>
            <div className="flex gap-1.5">
              <NativeSelect
                id="tx-person"
                value={personAccountId}
                onChange={(e) => {
                  const id = e.target.value;
                  setPersonAccountId(id);
                  const found = personAccounts.find((a) => a.id === id);
                  if (found) setBorrower(found.name);
                }}
              >
                <option value="">Choose person…</option>
                {personAccounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </NativeSelect>
              <Button
                type="button"
                variant="outline"
                size="icon"
                aria-label="Add new person account"
                title="Create new person account"
                onClick={() => setAddingPerson((v) => !v)}
              >
                <Plus className="size-4" />
              </Button>
            </div>
            {addingPerson && (
              <div className="flex gap-1.5 pt-1">
                <Input
                  aria-label="New person name"
                  value={newPersonName}
                  onChange={(e) => setNewPersonName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      createPersonAccount();
                    }
                  }}
                  placeholder="Person's name, e.g. Sam"
                  className="h-8"
                  autoFocus
                />
                <Button
                  type="button"
                  size="sm"
                  disabled={!newPersonName.trim()}
                  onClick={createPersonAccount}
                >
                  Create
                </Button>
              </div>
            )}
            {selectedPerson ? (
              <p className="text-xs text-muted-foreground" data-testid="person-net-summary">
                {selectedPersonNet > 0
                  ? `Net lent to ${selectedPerson.name}: ${money(selectedPersonNet)}`
                  : selectedPersonNet < 0
                    ? `Net borrowed from ${selectedPerson.name}: ${money(-selectedPersonNet)}`
                    : `Net balance with ${selectedPerson.name}: ${money(0)}`}
              </p>
            ) : (
              initial?.borrower && (
                <p className="text-xs text-muted-foreground">Legacy person: {initial.borrower}</p>
              )
            )}
          </div>
        )}
        {isReturn && (
          <div className="space-y-1.5">
            <Label htmlFor="tx-original">Original expense (optional)</Label>
            <NativeSelect
              id="tx-original"
              value={originalExpenseId}
              onChange={(e) => {
                setOriginalExpense(e.target.value);
                const expense = data.transactions.find((t) => t.id === e.target.value);
                if (expense) {
                  setSplit(expense.splits.length > 1);
                  setRows(expense.splits.map((s) => toRow({ ...s, amount: 0 })));
                  setTags(expense.tags.join(", "));
                }
              }}
            >
              <option value="">No linked expense</option>
              {data.transactions
                .filter((t) => t.kind === "expense" && t.id !== initial?.id)
                .map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.date} · {t.description} · {money(t.amount)}
                  </option>
                ))}
            </NativeSelect>
          </div>
        )}
        <div className="space-y-1.5">
          <Label htmlFor="tx-date">Date</Label>
          <Input id="tx-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="tx-desc">Description</Label>
          <Input
            id="tx-desc"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="e.g. Weekly groceries"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="tx-amount">Total amount</Label>
          <Input
            id="tx-amount"
            className="num"
            type="number"
            min="0"
            step="0.01"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="0.00"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="tx-purpose">Purpose</Label>
          <NativeSelect
            id="tx-purpose"
            value={purpose}
            onChange={(e) => setPurpose(e.target.value)}
          >
            <option value="">No purpose</option>
            {[...new Set([...data.purposes, ...(purpose ? [purpose] : [])])].map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </NativeSelect>
        </div>
        {!initial && !isPersonTx && (
          <div className="space-y-1.5">
            <Label htmlFor="tx-repeat">Repeat</Label>
            <NativeSelect
              id="tx-repeat"
              value={repeat}
              onChange={(e) => setRepeat(e.target.value as "" | Frequency)}
            >
              <option value="">Does not repeat</option>
              <option value="weekly">Every week</option>
              <option value="monthly">Every month</option>
            </NativeSelect>
          </div>
        )}
        <div className="space-y-1.5">
          <Label htmlFor="tx-tags">Tags</Label>
          <Input
            id="tx-tags"
            value={tags}
            onChange={(e) => setTags(e.target.value)}
            placeholder="comma separated"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="tx-comment">Comment</Label>
          <Input
            id="tx-comment"
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="optional note"
          />
        </div>
        {kind === "expense" && (
          <div className="space-y-1.5">
            <Label htmlFor="tx-debt">Loan / debt payment</Label>
            <NativeSelect id="tx-debt" value={debtId} onChange={(e) => setDebtId(e.target.value)}>
              <option value="">Not a debt payment</option>
              {data.debts.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </NativeSelect>
          </div>
        )}
      </div>

      {!noCats && (
        <div className="border-t border-border pt-3">
          <div className="mb-3 flex items-center justify-between gap-2">
            <span className="text-sm font-medium">Category</span>
            <div className="grid grid-cols-2 gap-1 rounded-md bg-muted p-0.5 text-xs">
              <Button
                type="button"
                size="sm"
                variant={!split ? "secondary" : "ghost"}
                onClick={() => toggleSplit(false)}
              >
                Single
              </Button>
              <Button
                type="button"
                size="sm"
                variant={split ? "secondary" : "ghost"}
                onClick={() => toggleSplit(true)}
              >
                Split (2+)
              </Button>
            </div>
          </div>
          <div className="space-y-2">
            {effectiveRows.map((r, i) => {
              const isLentCat = r.categoryId === LENT_CATEGORY_ID;
              const cat = isLentCat
                ? undefined
                : data.categories.find((c) => c.id === r.categoryId);
              return (
                <div
                  key={r.key}
                  className={`grid gap-2 rounded-md ${split ? "grid-cols-[1fr_1fr] border border-border p-2 sm:grid-cols-[1fr_1fr_6rem_auto]" : "grid-cols-2"}`}
                >
                  <NativeSelect
                    aria-label={`Category ${i + 1}`}
                    value={r.categoryId}
                    onChange={(e) =>
                      setRow(r.key, {
                        categoryId: e.target.value,
                        subcategoryId: "",
                        personAccountId:
                          e.target.value === LENT_CATEGORY_ID ? r.personAccountId : "",
                      })
                    }
                  >
                    <option value="">Category…</option>
                    {data.categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                    <option value={LENT_CATEGORY_ID}>Lent</option>
                  </NativeSelect>
                  {isLentCat ? (
                    <div className="flex gap-1">
                      <NativeSelect
                        aria-label={`Lent to person ${i + 1}`}
                        value={r.personAccountId}
                        onChange={(e) => setRow(r.key, { personAccountId: e.target.value })}
                      >
                        <option value="">Choose person…</option>
                        {personAccounts
                          .filter((a) => a.id !== accountId)
                          .map((a) => (
                            <option key={a.id} value={a.id}>
                              {a.name}
                            </option>
                          ))}
                      </NativeSelect>
                      <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        aria-label={`Add person for line ${i + 1}`}
                        title="Create new person account"
                        onClick={() => {
                          setAddingRowPersonKey((prev) => (prev === r.key ? null : r.key));
                          setNewRowPersonName("");
                        }}
                      >
                        <Plus className="size-4" />
                      </Button>
                    </div>
                  ) : (
                    <NativeSelect
                      aria-label={`Subcategory ${i + 1}`}
                      value={r.subcategoryId}
                      onChange={(e) => setRow(r.key, { subcategoryId: e.target.value })}
                      disabled={!cat?.subcategories.length}
                    >
                      <option value="">{cat ? "General" : "Subcategory…"}</option>
                      {cat?.subcategories.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </NativeSelect>
                  )}
                  {split && (
                    <>
                      <Input
                        aria-label={`Split amount ${i + 1}`}
                        className="num"
                        type="number"
                        min="0"
                        step="0.01"
                        value={r.amount}
                        onChange={(e) => setRow(r.key, { amount: e.target.value })}
                        placeholder="0.00"
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label="Remove line"
                        disabled={rows.length <= 2}
                        onClick={() => setRows((rs) => rs.filter((x) => x.key !== r.key))}
                      >
                        <Trash2 className="size-4" />
                      </Button>
                      <Input
                        aria-label={`Split tags ${i + 1}`}
                        className="col-span-full"
                        value={r.tags}
                        onChange={(e) => setRow(r.key, { tags: e.target.value })}
                        placeholder="Tags for this line (comma separated)"
                      />
                    </>
                  )}
                  {isLentCat && addingRowPersonKey === r.key && (
                    <div className="col-span-full flex gap-1.5 pt-1">
                      <Input
                        aria-label={`New person name ${i + 1}`}
                        value={newRowPersonName}
                        onChange={(e) => setNewRowPersonName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            createRowPersonAccount(r.key);
                          }
                        }}
                        placeholder="Person's name, e.g. Sam"
                        className="h-8"
                        autoFocus
                      />
                      <Button
                        type="button"
                        size="sm"
                        disabled={!newRowPersonName.trim()}
                        onClick={() => createRowPersonAccount(r.key)}
                      >
                        Create
                      </Button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          {split && (
            <div className="mt-3 flex items-center justify-between gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  setRows((rs) => [
                    ...rs,
                    { ...toRow(), amount: remaining > 0 ? remaining.toFixed(2) : "" },
                  ])
                }
              >
                <Plus className="size-4" /> Add line
              </Button>
              <span className={`num text-sm ${remaining === 0 ? "text-gain" : "text-loss"}`}>
                {remaining === 0 ? "Balanced" : `Remaining ${money(remaining)}`}
              </span>
            </div>
          )}
        </div>
      )}

      {error && <p className="text-sm text-loss">{error}</p>}
      <div className="flex justify-end gap-2">
        <Button variant="outline" onClick={onDone}>
          Cancel
        </Button>
        <Button onClick={save} disabled={!!error}>
          Save transaction
        </Button>
      </div>
    </div>
  );
}
