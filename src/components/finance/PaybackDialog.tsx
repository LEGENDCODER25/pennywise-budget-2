import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "./NativeSelect";
import { today, useFinance } from "@/lib/finance-store";
import { money, payableOwed, uid, validatePayback, type Account } from "@/lib/finance";

export function PaybackDialog({
  payable,
  onClose,
}: {
  payable: Account | null;
  onClose: () => void;
}) {
  return (
    <Dialog open={!!payable} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Record Payback</DialogTitle>
        </DialogHeader>
        {payable && <PaybackForm key={payable.id} payable={payable} onClose={onClose} />}
      </DialogContent>
    </Dialog>
  );
}

function PaybackForm({ payable, onClose }: { payable: Account; onClose: () => void }) {
  const { data, update } = useFinance();
  const owed = payableOwed(data, payable.id);
  const sources = data.accounts.filter(
    (a) => a.id !== payable.id && a.type !== "payable" && a.type !== "person",
  );
  const [from, setFrom] = useState(sources[0]?.id ?? "");
  const [date, setDate] = useState(today());
  const [amount, setAmount] = useState(String(owed));
  const error = !date ? "Choose a date." : validatePayback(data, payable.id, from, Number(amount));
  return (
    <div className="space-y-4">
      <p className="font-medium">
        {payable.lender || payable.name} · <span className="num">{money(owed)}</span> owed
      </p>
      <div className="space-y-1.5">
        <Label htmlFor="payback-date">Date</Label>
        <Input
          id="payback-date"
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="payback-amount">Amount</Label>
        <Input
          id="payback-amount"
          className="num"
          type="number"
          min="0.01"
          step="0.01"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="payback-from">Paid from account</Label>
        <NativeSelect id="payback-from" value={from} onChange={(e) => setFrom(e.target.value)}>
          <option value="">Choose account</option>
          {sources.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </NativeSelect>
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
            update((d) => ({
              ...d,
              transactions: [
                ...d.transactions,
                {
                  id: uid(),
                  accountId: from,
                  toAccountId: payable.id,
                  date,
                  description: `Payback — ${payable.lender || payable.name}`,
                  kind: "transfer",
                  amount: Number(amount),
                  splits: [],
                  tags: [],
                  includeInTotal: true,
                },
              ],
            }));
            toast.success("Payback recorded");
            onClose();
          }}
        >
          Record Payback
        </Button>
      </div>
    </div>
  );
}
