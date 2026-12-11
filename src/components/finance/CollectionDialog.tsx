import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "./NativeSelect";
import { useFinance } from "@/lib/finance-store";
import {
  accountBalance,
  buildCollectAllTransactions,
  cents,
  lentRemaining,
  money,
  txLentAmount,
  uid,
  validateCollection,
  type Account,
  type Transaction,
} from "@/lib/finance";

export function CollectionDialog({
  loan,
  personAccount,
  collectAll,
  onClose,
}: {
  loan: Transaction | null;
  personAccount?: Account | null | undefined;
  collectAll?: Account | null | undefined;
  onClose: () => void;
}) {
  const open = !!loan || !!collectAll;
  const dialogKey = collectAll ? `all-${collectAll.id}` : loan ? `tx-${loan.id}` : "closed";
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) onClose();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {collectAll ? `Collect All — ${collectAll.name}` : "Record Collection"}
          </DialogTitle>
        </DialogHeader>
        {open && (
          <CollectionForm
            key={dialogKey}
            loan={loan}
            personAccount={personAccount}
            collectAll={collectAll}
            onClose={onClose}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function CollectionForm({
  loan,
  personAccount,
  collectAll,
  onClose,
}: {
  loan: Transaction | null;
  personAccount?: Account | null | undefined;
  collectAll?: Account | null | undefined;
  onClose: () => void;
}) {
  const { data, update } = useFinance();
  const targetPerson =
    collectAll ??
    personAccount ??
    (loan?.personAccountId ? data.accounts.find((a) => a.id === loan.personAccountId) : undefined);
  const targetPersonId = targetPerson?.id;

  const pending = collectAll
    ? Math.max(0, accountBalance(data, collectAll.id))
    : loan
      ? lentRemaining(data, loan.id, targetPersonId)
      : 0;

  const receivingOptions = data.accounts.filter(
    (a) => a.id !== targetPersonId && a.type !== "person",
  );
  const selectableAccounts = receivingOptions.length
    ? receivingOptions
    : data.accounts.filter((a) => a.id !== targetPersonId);

  const defaultTo = (() => {
    if (loan && selectableAccounts.some((a) => a.id === loan.accountId)) return loan.accountId;
    if (collectAll) {
      const latestLent = data.transactions
        .filter((t) => txLentAmount(t, collectAll.id) > 0)
        .sort((a, b) => b.date.localeCompare(a.date))[0];
      if (latestLent && selectableAccounts.some((a) => a.id === latestLent.accountId))
        return latestLent.accountId;
    }
    return selectableAccounts[0]?.id ?? "";
  })();

  const [to, setTo] = useState(defaultTo);
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [amount, setAmount] = useState(pending > 0 ? String(pending) : "");
  const [comment, setComment] = useState("");

  const numericAmount = Number(amount);
  const error = !date
    ? "Choose a date."
    : collectAll
      ? !to || !data.accounts.some((a) => a.id === to && a.id !== collectAll.id)
        ? "Choose the receiving account."
        : !Number.isFinite(numericAmount) || cents(numericAmount) <= 0
          ? "Enter an amount greater than zero."
          : cents(numericAmount) > cents(pending)
            ? "Amount exceeds the pending balance."
            : null
      : loan
        ? validateCollection(data, loan.id, to, numericAmount, targetPersonId)
        : "Choose a loan to collect.";

  const label = targetPerson?.name ?? loan?.borrower ?? "Borrower";
  const trimmedComment = comment.trim();

  return (
    <div className="space-y-4">
      <p className="font-medium">
        {label} · <span className="num">{money(pending)}</span> pending
      </p>
      <div className="space-y-1.5">
        <Label htmlFor="collection-date">Date</Label>
        <Input
          id="collection-date"
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="collection-amount">Amount</Label>
        <Input
          id="collection-amount"
          className="num"
          type="number"
          min="0.01"
          step="0.01"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="collection-to">Receiving account</Label>
        <NativeSelect id="collection-to" value={to} onChange={(e) => setTo(e.target.value)}>
          <option value="">Choose account</option>
          {selectableAccounts.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </NativeSelect>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="collection-comment">Comment (optional)</Label>
        <Input
          id="collection-comment"
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          placeholder="e.g. Paid via Venmo"
        />
      </div>
      {error && <p className="text-sm text-loss">{error}</p>}
      <div className="flex justify-end gap-2">
        <Button variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button
          disabled={!!error}
          onClick={() => {
            if (error) return;
            if (collectAll) {
              const created = buildCollectAllTransactions(data, collectAll, {
                date,
                toAccountId: to,
                amount: numericAmount,
                ...(trimmedComment ? { comment: trimmedComment } : {}),
              });
              update((d) => ({
                ...d,
                transactions: [...d.transactions, ...created],
              }));
              toast.success("Collection recorded");
              onClose();
              return;
            }
            if (!loan) return;
            const borrowerLabel = targetPerson?.name ?? loan.borrower;
            update((d) => ({
              ...d,
              transactions: [
                ...d.transactions,
                {
                  id: uid(),
                  accountId: to,
                  date,
                  description: `Collection — ${borrowerLabel ?? loan.description}`,
                  kind: "collection",
                  amount: numericAmount,
                  splits: [],
                  tags: [],
                  lentId: loan.id,
                  ...(targetPersonId ? { personAccountId: targetPersonId } : {}),
                  ...(borrowerLabel ? { borrower: borrowerLabel } : {}),
                  ...(trimmedComment ? { comment: trimmedComment } : {}),
                  includeInTotal: loan.includeInTotal !== false,
                },
              ],
            }));
            toast.success("Collection recorded");
            onClose();
          }}
        >
          {collectAll ? "Collect All" : "Record Collection"}
        </Button>
      </div>
    </div>
  );
}
