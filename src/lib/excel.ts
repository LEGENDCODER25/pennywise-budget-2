import { accountBalance, accountTypeLabel, categoryLabel, type FinanceData } from "./finance";

/** Builds a multi-sheet .xlsx in the browser and downloads it. */
export async function exportExcel(data: FinanceData) {
  const XLSX = await import("xlsx");
  const wb = XLSX.utils.book_new();
  const add = (name: string, rows: Record<string, unknown>[]) =>
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), name);
  const acc = (id?: string) => data.accounts.find((a) => a.id === id)?.name ?? "";
  add("Accounts", data.accounts.map((a) => ({ Name: a.name, Type: accountTypeLabel(a.type), Opening: a.openingBalance, Balance: accountBalance(data, a.id), "Due day": a.dueDay ?? "", "Include in Total": a.includeInTotal !== false ? "Yes" : "No" })));
  add("Transactions", data.transactions.flatMap((t) => (t.splits.length ? t.splits : [null]).map((s) => ({ Date: t.date, Description: t.description, Type: t.kind, Account: acc(t.accountId), "To Account": acc(t.toAccountId), Total: t.amount, Category: s ? categoryLabel(data, s) : "", "Split amount": s?.amount ?? t.amount, Tags: t.tags.join(", "), Purpose: t.purpose ?? "", Borrower: t.borrower ?? "" }))));
  add("Debts", data.debts.map((d) => ({ Name: d.name, Lender: d.lender, Principal: d.principal, "Interest %": d.interestRate, "Minimum payment": d.minimumPayment, "Starting balance": d.startingBalance })));
  add("Budgets", data.budgets.map((b) => ({ Category: data.categories.find((c) => c.id === b.categoryId)?.name ?? "", "Monthly budget": b.amount })));
  add("Recurring", data.recurring.map((r) => ({ Description: r.template.description, Amount: r.template.amount, Frequency: r.frequency, "Next date": r.nextDate })));
  add("Stock", data.stock.map((s) => ({ Item: s.name, Unit: s.unit, Quantity: s.quantity })));
  XLSX.writeFile(wb, `ledgerly-${new Date().toISOString().slice(0, 10)}.xlsx`);
}
