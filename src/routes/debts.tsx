import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { PageTitle, Panel } from "@/components/finance/AppShell";
import { debtPaid, debtRemaining, money, uid, type Debt } from "@/lib/finance";
import { useFinance } from "@/lib/finance-store";

export const Route = createFileRoute("/debts")({
  head: () => ({
    meta: [
      { title: "Debts & Loans — Ledgerly" },
      { name: "description", content: "Track principal, interest, minimum payments and remaining balances." },
      { property: "og:title", content: "Debts & Loans — Ledgerly" },
      { property: "og:description", content: "Track principal, interest, minimum payments and remaining balances." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Debts,
});

const FIELDS = [
  ["name", "Name", "text"], ["lender", "Lender", "text"], ["principal", "Original principal", "number"],
  ["startingBalance", "Balance owed now", "number"], ["interestRate", "Interest rate (APR %)", "number"], ["minimumPayment", "Minimum payment", "number"],
] as const;
type Form = Record<(typeof FIELDS)[number][0], string>;
const blank: Form = { name: "", lender: "", principal: "", startingBalance: "", interestRate: "", minimumPayment: "" };

function Debts() {
  const { data, update } = useFinance();
  const [form, setForm] = useState<Form>(blank);
  const [editId, setEditId] = useState<string | null>(null);

  const save = () => {
    if (!form.name.trim()) return;
    const d: Debt = {
      id: editId ?? uid(), name: form.name.trim(), lender: form.lender.trim(),
      principal: Number(form.principal) || 0, startingBalance: Number(form.startingBalance || form.principal) || 0,
      interestRate: Number(form.interestRate) || 0, minimumPayment: Number(form.minimumPayment) || 0,
    };
    update((x) => ({ ...x, debts: editId ? x.debts.map((y) => (y.id === editId ? d : y)) : [...x.debts, d] }));
    toast.success(editId ? "Debt updated" : "Debt added");
    setForm(blank); setEditId(null);
  };

  return (
    <>
      <PageTitle title="Debts & Loans" sub="Link a payment by choosing the debt when you add an expense transaction — it reduces the balance here." />
      <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
        <div className="space-y-4">
          {data.debts.length === 0 && <Panel><p className="text-sm text-muted-foreground">No debts tracked.</p></Panel>}
          {data.debts.map((d) => {
            const remaining = debtRemaining(data, d.id);
            const paidPct = d.principal > 0 ? ((d.principal - remaining) / d.principal) * 100 : 0;
            const monthlyInterest = (remaining * d.interestRate) / 100 / 12;
            const payments = data.transactions.filter((t) => t.debtId === d.id).sort((a, b) => b.date.localeCompare(a.date));
            return (
              <Panel key={d.id}>
                <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
                  <div className="min-w-0">
                    <h2 className="truncate text-xl font-semibold">{d.name}</h2>
                    <p className="text-xs text-muted-foreground">{d.lender || "—"}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs uppercase tracking-widest text-muted-foreground">Remaining</p>
                    <p className="num text-2xl text-loss" data-testid={`remaining-${d.name}`}>{money(remaining)}</p>
                  </div>
                </div>
                <Progress value={paidPct} className="my-4 h-2" />
                <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
                  <div><dt className="text-xs text-muted-foreground">Principal</dt><dd className="num">{money(d.principal)}</dd></div>
                  <div><dt className="text-xs text-muted-foreground">APR</dt><dd className="num">{d.interestRate}%</dd></div>
                  <div><dt className="text-xs text-muted-foreground">Min. payment</dt><dd className="num">{money(d.minimumPayment)}</dd></div>
                  <div><dt className="text-xs text-muted-foreground">Est. interest / mo</dt><dd className="num">{money(monthlyInterest)}</dd></div>
                </dl>
                <div className="mt-4 border-t border-border pt-3">
                  <p className="mb-1 text-xs text-muted-foreground">Linked payments · {money(debtPaid(data, d.id))} total</p>
                  {payments.length === 0 ? <p className="text-xs text-muted-foreground">None yet.</p> : (
                    <ul className="space-y-0.5 text-sm">
                      {payments.slice(0, 5).map((t) => (
                        <li key={t.id} className="flex justify-between gap-2"><span><span className="num text-xs text-muted-foreground">{t.date}</span> {t.description}</span><span className="num">{money(t.amount)}</span></li>
                      ))}
                    </ul>
                  )}
                </div>
                <div className="mt-3 flex gap-2">
                  <Button variant="outline" size="sm" asChild><Link to="/transactions" search={{ account: "", category: "", tag: "" }}>Record payment</Link></Button>
                  <Button variant="ghost" size="sm" onClick={() => { setEditId(d.id); setForm({ name: d.name, lender: d.lender, principal: String(d.principal), startingBalance: String(d.startingBalance), interestRate: String(d.interestRate), minimumPayment: String(d.minimumPayment) }); }}>Edit</Button>
                  <Button variant="ghost" size="sm" className="text-destructive" onClick={() => {
                    if (payments.length) { toast.error("Unlink or delete its payments first."); return; }
                    update((x) => ({ ...x, debts: x.debts.filter((y) => y.id !== d.id) }));
                  }}>Delete</Button>
                </div>
              </Panel>
            );
          })}
        </div>
        <Panel title={editId ? "Edit debt" : "New debt or loan"}>
          <div className="space-y-3">
            {FIELDS.map(([k, label, type]) => (
              <div key={k} className="space-y-1.5">
                <Label htmlFor={`debt-${k}`}>{label}</Label>
                <Input id={`debt-${k}`} type={type} step="0.01" className={type === "number" ? "num" : ""} value={form[k]} onChange={(e) => setForm({ ...form, [k]: e.target.value })} />
              </div>
            ))}
            <div className="flex gap-2">
              <Button onClick={save} disabled={!form.name.trim()}>{editId ? "Save" : "Add debt"}</Button>
              {editId && <Button variant="outline" onClick={() => { setEditId(null); setForm(blank); }}>Cancel</Button>}
            </div>
          </div>
        </Panel>
      </div>
    </>
  );
}
