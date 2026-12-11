import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PageTitle, Panel } from "@/components/finance/AppShell";
import { NativeSelect } from "@/components/finance/NativeSelect";
import { BudgetBars } from "@/components/finance/BudgetBars";
import { useConfirm } from "@/components/finance/ConfirmDialog";
import { today, useFinance } from "@/lib/finance-store";

export const Route = createFileRoute("/budgets")({
  head: () => ({
    meta: [
      { title: "Budgets — Ledgerly" },
      { name: "description", content: "Monthly spending budgets per category with progress bars." },
      { property: "og:title", content: "Budgets — Ledgerly" },
      { property: "og:description", content: "Monthly spending budgets per category with progress bars." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Budgets,
});

function Budgets() {
  const { data, update } = useFinance();
  const ask = useConfirm();
  const [month, setMonth] = useState(today().slice(0, 7));
  const [categoryId, setCategory] = useState("");
  const [amount, setAmount] = useState("");
  const valid = !!categoryId && Number(amount) > 0;
  const save = () => {
    if (!valid) return;
    update((d) => ({
      ...d,
      budgets: [
        ...d.budgets.filter((b) => b.categoryId !== categoryId),
        { categoryId, amount: Math.round(Number(amount) * 100) / 100 },
      ],
    }));
    toast.success("Budget saved");
    setCategory("");
    setAmount("");
  };
  return (
    <>
      <PageTitle title="Budgets" sub="Monthly spending limits per category. Refunds and reimbursements count against spending." />
      <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
        <Panel>
          <div className="mb-4 flex items-center justify-between gap-2">
            <h2 className="text-lg font-semibold">Progress</h2>
            <Input aria-label="Month" type="month" value={month} onChange={(e) => setMonth(e.target.value)} className="h-9 w-40" />
          </div>
          <BudgetBars
            month={month}
            action={(b) => (
              <Button
                variant="ghost"
                size="icon"
                aria-label={`Delete ${b.name} budget`}
                onClick={async () => {
                  if (!(await ask({ title: `Delete the ${b.name} budget?`, action: "Delete" }))) return;
                  update((d) => ({ ...d, budgets: d.budgets.filter((x) => x.categoryId !== b.categoryId) }));
                }}
              >
                <Trash2 className="size-4" />
              </Button>
            )}
          />
        </Panel>
        <Panel title="Set a budget">
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="budget-cat">Category</Label>
              <NativeSelect id="budget-cat" value={categoryId} onChange={(e) => {
                setCategory(e.target.value);
                const b = data.budgets.find((x) => x.categoryId === e.target.value);
                setAmount(b ? String(b.amount) : "");
              }}>
                <option value="">Choose category</option>
                {data.categories.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </NativeSelect>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="budget-amount">Monthly budget</Label>
              <Input id="budget-amount" className="num" type="number" min="0" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0.00" />
            </div>
            <Button onClick={save} disabled={!valid}>Save budget</Button>
          </div>
        </Panel>
      </div>
    </>
  );
}
