import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useFinance } from "@/lib/finance-store";
import {
  money,
  returnSplits,
  returnedAmount,
  uid,
  validateReturn,
  type Transaction,
} from "@/lib/finance";

export type QuickReturn = { expense: Transaction; kind: "refund" | "reimbursement" };

export function QuickReturnDialog({
  value,
  onClose,
}: {
  value: QuickReturn | null;
  onClose: () => void;
}) {
  return (
    <Dialog open={!!value} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {value?.kind === "refund" ? "Mark as Refund" : "Record Reimbursement"}
          </DialogTitle>
        </DialogHeader>
        {value && <Form key={value.expense.id + value.kind} {...value} onClose={onClose} />}
      </DialogContent>
    </Dialog>
  );
}

function Form({ expense, kind, onClose }: QuickReturn & { onClose: () => void }) {
  const { data, update } = useFinance();
  const left = Math.max(
    0,
    (Math.round(expense.amount * 100) - Math.round(returnedAmount(data, expense.id) * 100)) / 100,
  );
  const [amount, setAmount] = useState(String(left));
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const error = !date ? "Choose a date." : validateReturn(data, expense, Number(amount));
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        {expense.description} · <span className="num">{money(expense.amount)}</span> ·{" "}
        <span className="num">{money(left)}</span> left to return
      </p>
      <div className="space-y-1.5">
        <Label htmlFor="return-amount">Returned amount</Label>
        <Input
          id="return-amount"
          className="num"
          type="number"
          min="0.01"
          step="0.01"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="return-date">Date</Label>
        <Input
          id="return-date"
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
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
            const amt = Number(amount);
            update((d) => ({
              ...d,
              transactions: [
                ...d.transactions,
                {
                  id: uid(),
                  accountId: expense.accountId,
                  date,
                  description: `${kind === "refund" ? "Refund" : "Reimbursement"} — ${expense.description}`,
                  kind,
                  amount: amt,
                  splits: returnSplits(expense, amt),
                  tags: expense.tags,
                  originalExpenseId: expense.id,
                  includeInTotal: expense.includeInTotal !== false,
                },
              ],
            }));
            toast.success(kind === "refund" ? "Refund recorded" : "Reimbursement recorded");
            onClose();
          }}
        >
          Save
        </Button>
      </div>
    </div>
  );
}
