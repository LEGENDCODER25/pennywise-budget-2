export type AccountType =
  "checking" | "savings" | "credit" | "cash" | "loan" | "payable" | "person" | "receivable";

export const ACCOUNT_TYPES: { value: AccountType; label: string }[] = [
  { value: "checking", label: "Checking" },
  { value: "savings", label: "Savings" },
  { value: "credit", label: "Credit Card" },
  { value: "cash", label: "Cash" },
  { value: "loan", label: "Loan" },
  { value: "payable", label: "Borrowed / Loan Payable" },
  { value: "person", label: "Person (Lent / Borrowed)" },
];
/** Legacy "receivable" accounts from older saved data keep working; new ones can't be created. */
export const accountTypeLabel = (t: AccountType) =>
  t === "receivable"
    ? "Money Lent (legacy)"
    : (ACCOUNT_TYPES.find((x) => x.value === t)?.label ?? t);

export interface Account {
  id: string;
  name: string;
  type: AccountType;
  /** Signed: money owed (credit card, loan) is negative. */
  openingBalance: number;
  defaultMode?: "income" | "expense";
  includeInTotal?: boolean;
  /** Payable: who lent the money to you. */
  lender?: string;
  /** Day of month (1-31) a credit card statement closes. */
  statementDay?: number;
  /** Day of month (1-31) a payment is due; enables reminders. */
  dueDay?: number;
  reminderSound?: ReminderSound;
  /** Key from ACCOUNT_ICONS shown next to the account. */
  icon?: string;
}
export type ReminderSound = "chime" | "bell" | "beep" | "none";
export interface Budget {
  categoryId: string;
  /** Monthly spending limit. */
  amount: number;
}
export type Frequency = "weekly" | "monthly";
export interface Recurring {
  id: string;
  frequency: Frequency;
  /** Date (YYYY-MM-DD) of the next entry to create. */
  nextDate: string;
  template: Omit<Transaction, "id" | "date">;
}
export interface Subcategory {
  id: string;
  name: string;
}
export interface Category {
  id: string;
  name: string;
  subcategories: Subcategory[];
}
export const LENT_CATEGORY_ID = "__lent__";

export interface Split {
  categoryId: string;
  subcategoryId?: string;
  amount: number;
  /** Tags for this split line; older data falls back to the transaction's tags. */
  tags?: string[];
  /** Person account linked when categoryId is LENT_CATEGORY_ID. */
  personAccountId?: string;
}
export type TxKind =
  "expense" | "income" | "lent" | "borrow" | "collection" | "refund" | "reimbursement" | "transfer";
/** Kinds chosen in the transaction form; collections are recorded from the Money Lent section. */
export const TX_TYPES: TxKind[] = [
  "expense",
  "income",
  "lent",
  "borrow",
  "refund",
  "reimbursement",
  "transfer",
];
export const KIND_LABEL: Record<TxKind, string> = {
  expense: "Expense",
  income: "Income",
  lent: "Lent",
  borrow: "Borrow",
  collection: "Collection",
  refund: "Refund",
  reimbursement: "Reimbursement",
  transfer: "Transfer",
};
/** Kinds with no category splits. */
export const isUncategorized = (k: TxKind) =>
  k === "transfer" || k === "lent" || k === "borrow" || k === "collection";
export interface Transaction {
  id: string;
  accountId: string;
  date: string;
  description: string;
  kind: TxKind;
  amount: number;
  splits: Split[];
  tags: string[];
  debtId?: string;
  originalExpenseId?: string;
  toAccountId?: string;
  /** Person account linked to a lent, borrow, or collection transaction. */
  personAccountId?: string;
  direction?: "credit" | "debit";
  includeInTotal?: boolean;
  /** Lent: who borrowed. Collection: copied from the loan. */
  borrower?: string;
  /** Collection: id of the "lent" transaction it repays. */
  lentId?: string;
  /** One of FinanceData.purposes, chosen from the Purpose dropdown. */
  purpose?: string;
  /** Created automatically from this recurring rule. */
  recurringId?: string;
  /** Free-text note, e.g. added when recording a collection. */
  comment?: string;
}
export interface Debt {
  id: string;
  name: string;
  lender: string;
  principal: number;
  interestRate: number;
  minimumPayment: number;
  /** Balance owed when tracking started; linked payments reduce it. */
  startingBalance: number;
}
export interface StockItem {
  id: string;
  name: string;
  unit: string;
  quantity: number;
}
export interface FinanceData {
  accounts: Account[];
  categories: Category[];
  transactions: Transaction[];
  debts: Debt[];
  stock: StockItem[];
  /** Options for the transaction Purpose dropdown, edited in Settings. */
  purposes: string[];
  budgets: Budget[];
  recurring: Recurring[];
  /** Deleted items kept for TRASH_DAYS so they can be restored. */
  trash: TrashItem[];
  settings: AppSettings;
}
export type Language = "en" | "pa" | "both";
export type AutoBackupFrequency = "daily" | "weekly" | "on_change";
export interface AppSettings {
  language: Language;
  /** SHA-256 hex of the 4-digit Trash Bin PIN. */
  pinHash?: string;
  autoBackupEnabled?: boolean;
  autoBackupFrequency?: AutoBackupFrequency;
  lastAutoBackupAt?: string;
}
export type TrashType = "transaction" | "account" | "category";
export interface TrashItem {
  id: string;
  type: TrashType;
  deletedAt: string;
  item: Transaction | Account | Category;
}
export const TRASH_DAYS = 15;

export const DEFAULT_PURPOSES = ["Personal", "Household", "Business", "Gift"];

export const uid = () => crypto.randomUUID();
export const cents = (n: number) => Math.round(n * 100);

export const money = (n: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(n);

export function splitRemaining(total: number, splits: Pick<Split, "amount">[]) {
  return (cents(total) - splits.reduce((s, x) => s + cents(x.amount), 0)) / 100;
}

export function validateSplits(total: number, splits: Split[]): string | null {
  if (!(total > 0)) return "Enter a total amount greater than zero.";
  if (splits.length === 0) return "Choose a category.";
  if (splits.some((s) => !s.categoryId)) return "Every line needs a category.";
  if (splits.some((s) => s.categoryId === LENT_CATEGORY_ID && !s.personAccountId))
    return "Choose or add a person for each Lent line.";
  if (splits.some((s) => !(s.amount > 0)))
    return "Every split line needs an amount greater than zero.";
  const rem = splitRemaining(total, splits);
  if (rem !== 0)
    return rem > 0
      ? `${money(rem)} still unassigned.`
      : `Splits exceed the total by ${money(-rem)}.`;
  return null;
}

export const signed = (t: Transaction) => {
  if (t.kind === "transfer" || t.kind === "lent") return -t.amount;
  if (t.kind === "collection" || t.kind === "borrow") return t.amount;
  if (t.direction) return t.direction === "credit" ? t.amount : -t.amount;
  return t.kind === "expense" ? -t.amount : t.amount;
};

export function includedTransaction(data: FinanceData, t: Transaction) {
  return (
    t.includeInTotal !== false &&
    data.accounts.find((a) => a.id === t.accountId)?.includeInTotal !== false
  );
}

export function incomeTotal(data: FinanceData, txs = data.transactions) {
  return (
    txs
      .filter((t) => t.kind === "income" && includedTransaction(data, t))
      .reduce((sum, t) => sum + cents(signed(t)), 0) / 100
  );
}

export function isTransactionForAccount(t: Transaction, accountId: string) {
  return (
    t.accountId === accountId ||
    t.toAccountId === accountId ||
    t.personAccountId === accountId ||
    t.splits.some((s) => s.categoryId === LENT_CATEGORY_ID && s.personAccountId === accountId)
  );
}

/** Total lent amount on a transaction (from kind === "lent" or split lines marked Lent). */
export function txLentAmount(t: Transaction, personAccountId?: string): number {
  if (t.kind === "lent") {
    if (personAccountId && t.personAccountId !== personAccountId) return 0;
    return t.amount;
  }
  if (t.kind === "transfer" || t.kind === "collection" || t.kind === "borrow") return 0;
  if (t.kind === "refund" || t.kind === "reimbursement" || t.direction === "credit") return 0;
  return (
    t.splits
      .filter(
        (s) =>
          s.categoryId === LENT_CATEGORY_ID &&
          (!personAccountId || s.personAccountId === personAccountId),
      )
      .reduce((sum, s) => sum + cents(s.amount), 0) / 100
  );
}

/** How one transaction moves a given account's balance (signed). */
export function accountEffect(t: Transaction, accountId: string) {
  if (t.kind === "transfer" && t.toAccountId === accountId) return t.amount;
  let delta = 0;
  let matched = false;
  if (t.personAccountId === accountId) {
    matched = true;
    if (t.kind === "lent") delta += cents(t.amount);
    else if (t.kind === "borrow" || t.kind === "collection") delta -= cents(t.amount);
  }
  const splitLentCents = t.splits
    .filter((s) => s.categoryId === LENT_CATEGORY_ID && s.personAccountId === accountId)
    .reduce((sum, s) => sum + cents(s.amount), 0);
  if (splitLentCents > 0) {
    matched = true;
    const outSign =
      t.kind === "refund" || t.kind === "reimbursement" || t.direction === "credit" ? -1 : 1;
    delta += outSign * splitLentCents;
  }
  if (t.accountId === accountId) {
    matched = true;
    delta += cents(signed(t));
  }
  return matched ? delta / 100 : signed(t);
}

export function accountBalance(data: FinanceData, accountId: string, totalsOnly = false) {
  const acc = data.accounts.find((a) => a.id === accountId);
  const flow = data.transactions
    .filter(
      (t) => isTransactionForAccount(t, accountId) && (!totalsOnly || t.includeInTotal !== false),
    )
    .reduce((s, t) => s + cents(accountEffect(t, accountId)), 0);
  return (cents(acc?.openingBalance ?? 0) + flow) / 100;
}

export function debtPaid(data: FinanceData, debtId: string, totalsOnly = false) {
  return (
    data.transactions
      .filter(
        (t) =>
          t.debtId === debtId &&
          t.kind === "expense" &&
          (!totalsOnly || includedTransaction(data, t)),
      )
      .reduce((s, t) => s - cents(signed(t)), 0) / 100
  );
}

export function debtRemaining(data: FinanceData, debtId: string, totalsOnly = false) {
  const d = data.debts.find((x) => x.id === debtId);
  if (!d) return 0;
  return Math.max(0, (cents(d.startingBalance) - cents(debtPaid(data, debtId, totalsOnly))) / 100);
}

export function netWorth(data: FinanceData) {
  let assets = 0;
  let liabilities = 0;
  const accountIds = new Set(data.accounts.map((a) => a.id));
  for (const a of data.accounts) {
    if (a.includeInTotal === false) continue;
    const b = cents(accountBalance(data, a.id, true));
    if (b >= 0) assets += b;
    else liabilities += -b;
  }
  for (const t of data.transactions)
    if (
      t.kind === "lent" &&
      (!t.personAccountId || !accountIds.has(t.personAccountId)) &&
      includedTransaction(data, t)
    )
      assets += cents(lentRemaining(data, t.id));
  for (const d of data.debts) liabilities += cents(debtRemaining(data, d.id, true));
  return {
    assets: assets / 100,
    liabilities: liabilities / 100,
    net: (assets - liabilities) / 100,
  };
}

export function lentCollected(data: FinanceData, lentId: string, personAccountId?: string) {
  return (
    data.transactions
      .filter(
        (t) =>
          t.kind === "collection" &&
          t.lentId === lentId &&
          (!personAccountId || !t.personAccountId || t.personAccountId === personAccountId),
      )
      .reduce((s, t) => s + cents(t.amount), 0) / 100
  );
}

export function lentRemaining(data: FinanceData, lentId: string, personAccountId?: string) {
  const l = data.transactions.find((t) => t.id === lentId);
  const base = l ? txLentAmount(l, personAccountId) : 0;
  if (base <= 0) return 0;
  return Math.max(0, (cents(base) - cents(lentCollected(data, lentId, personAccountId))) / 100);
}

export function validateCollection(
  data: FinanceData,
  lentId: string,
  toAccountId: string,
  amount: number,
  personAccountId?: string,
) {
  const loan = data.transactions.find((t) => t.id === lentId);
  if (!loan || txLentAmount(loan, personAccountId) <= 0) return "Choose a loan to collect.";
  if (!data.accounts.some((a) => a.id === toAccountId)) return "Choose the receiving account.";
  if (personAccountId && toAccountId === personAccountId)
    return "Receiving account must be different from this person.";
  if (!Number.isFinite(amount) || cents(amount) <= 0) return "Enter an amount greater than zero.";
  if (cents(amount) > cents(lentRemaining(data, lentId, personAccountId)))
    return "Amount exceeds the pending balance.";
  return null;
}

/** Amount already refunded or reimbursed against an expense. */
export function returnedAmount(data: FinanceData, expenseId: string) {
  return (
    data.transactions
      .filter(
        (t) =>
          (t.kind === "refund" || t.kind === "reimbursement") && t.originalExpenseId === expenseId,
      )
      .reduce((s, t) => s + cents(t.amount), 0) / 100
  );
}

/** Only debit (money-out) expenses can be refunded or reimbursed. */
export const canReturn = (t: Transaction) => t.kind === "expense" && t.direction !== "credit";

export function validateReturn(
  data: FinanceData,
  expense: Transaction,
  amount: number,
  splitIndex?: number,
) {
  if (!canReturn(expense)) return "Expenses recorded as Credit (+) can't be returned.";
  if (splitIndex !== undefined) {
    const s = expense.splits[splitIndex];
    if (!s) return "Choose which split is being returned.";
    const left = cents(s.amount) - cents(returnedOnSplit(data, expense, splitIndex));
    if (Number.isFinite(amount) && cents(amount) > left)
      return `Only ${money(Math.max(0, left) / 100)} is left to return on this split.`;
  }
  if (!Number.isFinite(amount) || cents(amount) <= 0) return "Enter an amount greater than zero.";
  const left = cents(expense.amount) - cents(returnedAmount(data, expense.id));
  if (cents(amount) > left) return `Only ${money(Math.max(0, left) / 100)} is left to return.`;
  return null;
}

/** Spread a returned amount across the expense's splits proportionally, in cents; remainder to the first lines. */
export function returnSplits(expense: Transaction, amount: number): Split[] {
  const total = cents(amount);
  const base = expense.splits.reduce((s, x) => s + cents(x.amount), 0);
  if (!expense.splits.length || base <= 0) return [];
  const shares = expense.splits.map((x) => Math.floor((cents(x.amount) * total) / base));
  let rest = total - shares.reduce((a, b) => a + b, 0);
  for (let i = 0; rest > 0; i = (i + 1) % shares.length, rest--) shares[i] = (shares[i] ?? 0) + 1;
  return expense.splits
    .map((x, i) => ({
      categoryId: x.categoryId,
      ...(x.subcategoryId ? { subcategoryId: x.subcategoryId } : {}),
      amount: (shares[i] ?? 0) / 100,
    }))
    .filter((x) => x.amount > 0);
}

export interface Breakdown {
  categoryId: string;
  name: string;
  total: number;
  subs: { id: string; name: string; total: number }[];
}

export function spendingBreakdown(data: FinanceData, txs = data.transactions): Breakdown[] {
  const map = new Map<string, Map<string, number>>();
  for (const t of txs) {
    if (!["expense", "refund", "reimbursement"].includes(t.kind) || !includedTransaction(data, t))
      continue;
    for (const s of t.splits) {
      if (s.categoryId === LENT_CATEGORY_ID) continue;
      const sub = map.get(s.categoryId) ?? new Map<string, number>();
      const key = s.subcategoryId ?? "";
      sub.set(key, (sub.get(key) ?? 0) - cents(s.amount) * Math.sign(signed(t)));
      map.set(s.categoryId, sub);
    }
  }
  const out: Breakdown[] = [];
  for (const [catId, subs] of map) {
    const cat = data.categories.find((c) => c.id === catId);
    const list = [...subs].map(([id, c]) => ({
      id,
      name: id ? (cat?.subcategories.find((s) => s.id === id)?.name ?? "Deleted") : "General",
      total: c / 100,
    }));
    list.sort((a, b) => b.total - a.total);
    out.push({
      categoryId: catId,
      name: cat?.name ?? "Deleted category",
      total: list.reduce((s, x) => s + cents(x.total), 0) / 100,
      subs: list,
    });
  }
  return out.sort((a, b) => b.total - a.total);
}

export interface LedgerFilter {
  account?: string;
  category?: string;
  tag?: string;
}

export function filterTransactions(data: FinanceData, f: LedgerFilter) {
  return data.transactions
    .filter((t) => !f.account || isTransactionForAccount(t, f.account))
    .filter((t) => !f.category || t.splits.some((s) => s.categoryId === f.category))
    .filter((t) => !f.tag || t.tags.includes(f.tag))
    .sort((a, b) => b.date.localeCompare(a.date));
}

export function allTags(data: FinanceData) {
  return [...new Set(data.transactions.flatMap((t) => t.tags))].sort();
}

export function categoryLabel(data: FinanceData, s: Split) {
  if (s.categoryId === LENT_CATEGORY_ID) {
    const person = s.personAccountId
      ? data.accounts.find((a) => a.id === s.personAccountId)?.name
      : undefined;
    return person ? `Lent · ${person}` : "Lent";
  }
  const c = data.categories.find((x) => x.id === s.categoryId);
  const sub = c?.subcategories.find((x) => x.id === s.subcategoryId);
  return sub ? `${c?.name} › ${sub.name}` : (c?.name ?? "—");
}

const csvCell = (v: string | number) => {
  const s = String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export function toCSV(data: FinanceData, txs = data.transactions) {
  const rows: (string | number)[][] = [
    [
      "Date",
      "Description",
      "Account",
      "To Account",
      "Type",
      "Total",
      "Category",
      "Subcategory",
      "Split amount",
      "Tags",
      "Debt",
      "Original Expense",
      "Direction",
      "Include in Total",
      "Borrower",
    ],
  ];
  for (const t of txs) {
    for (const s of t.splits.length ? t.splits : [{ categoryId: "", amount: t.amount }]) {
      const isLentSplit = s.categoryId === LENT_CATEGORY_ID;
      const c = isLentSplit ? undefined : data.categories.find((x) => x.id === s.categoryId);
      const splitPerson =
        isLentSplit && "personAccountId" in s && s.personAccountId
          ? data.accounts.find((a) => a.id === s.personAccountId)?.name
          : undefined;
      rows.push([
        t.date,
        t.description,
        data.accounts.find((a) => a.id === t.accountId)?.name ?? "",
        data.accounts.find((a) => a.id === t.toAccountId)?.name ?? "",
        t.kind,
        t.amount.toFixed(2),
        isLentSplit ? "Lent" : (c?.name ?? ""),
        isLentSplit
          ? (splitPerson ?? "")
          : (c?.subcategories.find((x) => x.id === s.subcategoryId)?.name ?? ""),
        s.amount.toFixed(2),
        t.tags.join("; "),
        data.debts.find((d) => d.id === t.debtId)?.name ?? "",
        t.originalExpenseId ?? "",
        t.direction ?? "default",
        t.includeInTotal !== false ? "Yes" : "No",
        splitPerson ?? t.borrower ?? "",
      ]);
    }
  }
  return rows.map((r) => r.map(csvCell).join(",")).join("\n");
}

// Multiple tags share a split's cents equally; the remainder goes to the first tags.
export function tagBreakdown(
  data: FinanceData,
  categoryId: string,
  subcategoryId: string,
  txs = data.transactions,
) {
  const totals = new Map<string, number>();
  for (const t of txs) {
    if (!["expense", "refund", "reimbursement"].includes(t.kind) || !includedTransaction(data, t))
      continue;
    for (const split of t.splits) {
      if (split.categoryId !== categoryId || (split.subcategoryId ?? "") !== subcategoryId)
        continue;
      const tags = [...new Set(split.tags ?? t.tags)].sort();
      if (!tags.length) tags.push("Untagged");
      const value = cents(split.amount);
      tags.forEach((tag, i) => {
        const share = Math.floor(value / tags.length) + (i < value % tags.length ? 1 : 0);
        totals.set(tag, (totals.get(tag) ?? 0) - share * Math.sign(signed(t)));
      });
    }
  }
  return [...totals]
    .map(([name, total]) => ({ name, total: total / 100 }))
    .sort((a, b) => b.total - a.total);
}

export function validateTransfer(
  data: FinanceData,
  fromId: string,
  toId: string,
  amount: number,
  collection = false,
) {
  const from = data.accounts.find((a) => a.id === fromId);
  const to = data.accounts.find((a) => a.id === toId);
  if (!from || !to) return "Choose both accounts.";
  if (fromId === toId) return "Choose two different accounts.";
  if (!Number.isFinite(amount) || cents(amount) <= 0) return "Enter an amount greater than zero.";
  if (
    collection &&
    (from.type !== "receivable" || !["checking", "savings", "cash"].includes(to.type))
  )
    return "Choose a receivable and a bank or cash account.";
  if (from.type === "receivable" && cents(amount) > cents(accountBalance(data, fromId)))
    return "Amount exceeds the balance owed.";
  return null;
}

export function adjustStockQuantity(quantity: number, delta: number) {
  return Math.max(0, Math.round((quantity + delta) * 1000) / 1000);
}

export function emptyData(): FinanceData {
  return {
    accounts: [],
    categories: [],
    transactions: [],
    debts: [],
    stock: [],
    purposes: [...DEFAULT_PURPOSES],
    budgets: [],
    recurring: [],
    trash: [],
    settings: { language: "en" },
  };
}

export function sampleData(): FinanceData {
  const sub = (name: string) => ({ id: uid(), name });
  const food = { id: uid(), name: "Food", subcategories: [sub("Groceries"), sub("Dining Out")] };
  const home = { id: uid(), name: "Housing", subcategories: [sub("Rent"), sub("Utilities")] };
  const trans = { id: uid(), name: "Transport", subcategories: [sub("Fuel"), sub("Transit")] };
  const income = { id: uid(), name: "Income", subcategories: [sub("Salary"), sub("Side work")] };
  const debtCat = {
    id: uid(),
    name: "Debt Payments",
    subcategories: [sub("Loan"), sub("Credit card")],
  };
  const checking: Account = {
    id: uid(),
    name: "Everyday Checking",
    type: "checking",
    openingBalance: 2400,
  };
  const savings: Account = {
    id: uid(),
    name: "Rainy Day Savings",
    type: "savings",
    openingBalance: 8200,
  };
  const card: Account = { id: uid(), name: "Rewards Card", type: "credit", openingBalance: -640 };
  const cash: Account = { id: uid(), name: "Wallet", type: "cash", openingBalance: 120 };
  const car: Debt = {
    id: uid(),
    name: "Car loan",
    lender: "Northside Credit Union",
    principal: 18000,
    interestRate: 6.4,
    minimumPayment: 345,
    startingBalance: 11250,
  };
  const d = new Date();
  const day = (n: number) =>
    new Date(d.getFullYear(), d.getMonth(), d.getDate() - n).toISOString().slice(0, 10);
  const s = (c: Category, i: number | null, amount: number): Split =>
    i === null || !c.subcategories[i]
      ? { categoryId: c.id, amount }
      : { categoryId: c.id, subcategoryId: c.subcategories[i]?.id ?? "", amount };
  const tx = (
    accountId: string,
    n: number,
    description: string,
    kind: TxKind,
    amount: number,
    splits: Split[],
    tags: string[] = [],
    debtId?: string,
  ): Transaction => ({
    id: uid(),
    accountId,
    date: day(n),
    description,
    kind,
    amount,
    splits,
    tags,
    ...(debtId ? { debtId } : {}),
  });
  return {
    accounts: [checking, savings, card, cash],
    categories: [food, home, trans, income, debtCat],
    debts: [car],
    stock: [],
    budgets: [{ categoryId: food.id, amount: 400 }],
    recurring: [],
    trash: [],
    settings: { language: "en" },
    purposes: [...DEFAULT_PURPOSES],
    transactions: [
      tx(checking.id, 1, "Paycheck", "income", 3100, [s(income, 0, 3100)]),
      tx(checking.id, 2, "Rent — December", "expense", 1450, [s(home, 0, 1450)]),
      tx(
        card.id,
        3,
        "Market Hall run",
        "expense",
        132.4,
        [s(food, 0, 98.4), s(home, 1, 34)],
        ["household"],
      ),
      tx(card.id, 5, "Dinner with Sam", "expense", 64.2, [s(food, 1, 64.2)], ["social"]),
      tx(cash.id, 6, "Bus pass", "expense", 45, [s(trans, 1, 45)]),
      tx(checking.id, 7, "Car loan payment", "expense", 345, [s(debtCat, 0, 345)], [], car.id),
      tx(card.id, 9, "Gas station", "expense", 52.75, [s(trans, 0, 52.75)], ["roadtrip"]),
      tx(checking.id, 12, "Electric bill", "expense", 88.3, [s(home, 1, 88.3)]),
      tx(checking.id, 14, "Logo design gig", "income", 400, [s(income, 1, 400)], ["freelance"]),
    ],
  };
}

const COLLECTIONS = ["accounts", "categories", "transactions", "debts", "stock"] as const;
const FILLED = [...COLLECTIONS, "purposes", "budgets", "recurring", "trash"] as const;

/** Upgrade any saved/backup object to the current shape without dropping anything. */
export function normalizeData(raw: unknown): FinanceData {
  if (!raw || typeof raw !== "object" || Array.isArray(raw))
    throw new Error("Not a Ledgerly backup.");
  const src = raw as Record<string, unknown>;
  const out: Record<string, unknown> = { ...emptyData(), ...src };
  const base = emptyData() as unknown as Record<string, unknown>;
  for (const k of FILLED) out[k] = Array.isArray(src[k]) ? src[k] : base[k];
  const st = src["settings"];
  out["settings"] = {
    ...(base["settings"] as AppSettings),
    ...(st && typeof st === "object" && !Array.isArray(st) ? st : {}),
  };
  return out as unknown as FinanceData;
}

export function isBackupLike(raw: unknown): boolean {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return false;
  const src = raw as Record<string, unknown>;
  return COLLECTIONS.some((k) => Array.isArray(src[k]));
}

// ---------- Borrowed money (payables) ----------
/** What you still owe on a payable account (positive). */
export const payableOwed = (data: FinanceData, accountId: string) =>
  Math.max(0, -accountBalance(data, accountId));

/** Paybacks are transfers into the payable account. */
export const paybacks = (data: FinanceData, accountId: string) =>
  data.transactions
    .filter((t) => t.kind === "transfer" && t.toAccountId === accountId)
    .sort((a, b) => b.date.localeCompare(a.date));

export function validatePayback(
  data: FinanceData,
  payableId: string,
  fromId: string,
  amount: number,
) {
  const err = validateTransfer(data, fromId, payableId, amount);
  if (err) return err;
  if (cents(amount) > cents(payableOwed(data, payableId))) return "Amount exceeds what you owe.";
  return null;
}

// ---------- Budgets ----------
export function budgetProgress(data: FinanceData, monthKey: string) {
  const spent = new Map(
    spendingBreakdown(
      data,
      data.transactions.filter((t) => t.date.startsWith(monthKey)),
    ).map((b) => [b.categoryId, b.total]),
  );
  return data.budgets.map((b) => {
    const used = spent.get(b.categoryId) ?? 0;
    return {
      categoryId: b.categoryId,
      name: data.categories.find((c) => c.id === b.categoryId)?.name ?? "Deleted category",
      budget: b.amount,
      spent: used,
      left: (cents(b.amount) - cents(used)) / 100,
      pct: b.amount > 0 ? Math.round((used / b.amount) * 100) : 0,
    };
  });
}

// ---------- Dates ----------
const ymd = (d: Date) => d.toISOString().slice(0, 10);
const parse = (s: string) => new Date(`${s}T00:00:00Z`);
const daysIn = (y: number, m: number) => new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
/** Same day next month, clamped to month end (Jan 31 → Feb 28). `anchor` keeps the original day. */
export function addMonth(date: string, anchor = parse(date).getUTCDate()) {
  const d = parse(date);
  const y = d.getUTCFullYear() + (d.getUTCMonth() === 11 ? 1 : 0);
  const m = (d.getUTCMonth() + 1) % 12;
  return ymd(new Date(Date.UTC(y, m, Math.min(anchor, daysIn(y, m)))));
}
export function advance(date: string, f: Frequency, anchor?: number) {
  if (f === "monthly") return addMonth(date, anchor);
  const d = parse(date);
  d.setUTCDate(d.getUTCDate() + 7);
  return ymd(d);
}

// ---------- Recurring ----------
/** Create every scheduled entry due on or before `today` and move rules forward. */
export function applyRecurring(data: FinanceData, today: string): FinanceData {
  if (!data.recurring.length) return data;
  const created: Transaction[] = [];
  let changed = false;
  const recurring = data.recurring.map((r) => {
    let next = r.nextDate;
    const anchor = Number(r.nextDate.slice(8, 10));
    for (let i = 0; next <= today && i < 500; i++) {
      created.push({ ...r.template, id: uid(), date: next, recurringId: r.id });
      next = advance(next, r.frequency, anchor);
    }
    if (next === r.nextDate) return r;
    changed = true;
    return { ...r, nextDate: next };
  });
  return changed ? { ...data, recurring, transactions: [...data.transactions, ...created] } : data;
}

// ---------- Payment reminders ----------
/** Next date (on or after today) that falls on the account's due day. */
export function nextDueDate(dueDay: number, today: string) {
  const d = parse(today);
  const y = d.getUTCFullYear();
  const m = d.getUTCMonth();
  const thisMonth = ymd(new Date(Date.UTC(y, m, Math.min(dueDay, daysIn(y, m)))));
  return thisMonth >= today ? thisMonth : addMonth(thisMonth, dueDay);
}
export const daysBetween = (a: string, b: string) =>
  Math.round((parse(b).getTime() - parse(a).getTime()) / 86400000);

const icsText = (s: string) => s.replace(/[\\;,]/g, (c) => `\\${c}`).replace(/\n/g, "\\n");
export function icsReminder(account: Account, today: string, stamp = new Date()) {
  const day = account.dueDay ?? 1;
  const start = nextDueDate(day, today).replace(/-/g, "");
  const dt = stamp.toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z";
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Ledgerly//Payment reminder//EN",
    "CALSCALE:GREGORIAN",
    "BEGIN:VEVENT",
    `UID:ledgerly-${account.id}@ledgerly`,
    `DTSTAMP:${dt}`,
    `DTSTART;VALUE=DATE:${start}`,
    `RRULE:FREQ=MONTHLY;BYMONTHDAY=${day > 28 ? -1 : day}`,
    `SUMMARY:${icsText(`Payment due: ${account.name}`)}`,
    `DESCRIPTION:${icsText("Reminder from Ledgerly")}`,
    "BEGIN:VALARM",
    "ACTION:DISPLAY",
    `DESCRIPTION:${icsText(`${account.name} payment is due`)}`,
    "TRIGGER:-P1D",
    "END:VALARM",
    "BEGIN:VALARM",
    "ACTION:DISPLAY",
    `DESCRIPTION:${icsText(`${account.name} payment is due today`)}`,
    "TRIGGER:PT9H",
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");
}

// ---------- Charts ----------
export function monthlyIncomeExpense(data: FinanceData, today: string, months = 6) {
  const out: { month: string; label: string; income: number; expenses: number }[] = [];
  const d = parse(today);
  for (let i = months - 1; i >= 0; i--) {
    const m = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - i, 1));
    const key = ymd(m).slice(0, 7);
    const txs = data.transactions.filter((t) => t.date.startsWith(key));
    out.push({
      month: key,
      label: m.toLocaleString("en-US", { month: "short", timeZone: "UTC" }),
      income: incomeTotal(data, txs),
      expenses: spendingBreakdown(data, txs).reduce((s, b) => s + cents(b.total), 0) / 100,
    });
  }
  return out;
}

/** Amount already returned against one split line (matched by category + subcategory). */
export function returnedOnSplit(data: FinanceData, expense: Transaction, index: number) {
  const s = expense.splits[index];
  if (!s) return 0;
  let c = 0;
  for (const t of data.transactions)
    if ((t.kind === "refund" || t.kind === "reimbursement") && t.originalExpenseId === expense.id)
      for (const r of t.splits)
        if (r.categoryId === s.categoryId && (r.subcategoryId ?? "") === (s.subcategoryId ?? ""))
          c += cents(r.amount);
  return c / 100;
}

/** Return only against one split line of the expense. */
export function returnOneSplit(expense: Transaction, index: number, amount: number): Split[] {
  const s = expense.splits[index];
  if (!s) return [];
  return [
    {
      categoryId: s.categoryId,
      ...(s.subcategoryId ? { subcategoryId: s.subcategoryId } : {}),
      amount: cents(amount) / 100,
    },
  ];
}

// ---------- Total balance (cash on hand) ----------
/** Loans and borrowed-money accounts don't reduce the cash you hold. */
export const isLongTermDebt = (a: Account) => a.type === "loan" || a.type === "payable";

/** Sum of included non-debt account balances: drops when you lend or pay back, rises when you collect or borrow. */
export function totalBalance(data: FinanceData) {
  return (
    data.accounts
      .filter(
        (a) =>
          a.includeInTotal !== false &&
          !isLongTermDebt(a) &&
          a.type !== "person" &&
          a.type !== "receivable",
      )
      .reduce((s, a) => s + cents(accountBalance(data, a.id, true)), 0) / 100
  );
}

/** Account balance right after each of its transactions (oldest first by date, then entry order). */
export function runningBalances(data: FinanceData, accountId: string) {
  const acc = data.accounts.find((a) => a.id === accountId);
  const out = new Map<string, number>();
  let bal = cents(acc?.openingBalance ?? 0);
  data.transactions
    .map((t, i) => ({ t, i }))
    .filter(({ t }) => isTransactionForAccount(t, accountId))
    .sort((a, b) => a.t.date.localeCompare(b.t.date) || a.i - b.i)
    .forEach(({ t }) => {
      bal += cents(accountEffect(t, accountId));
      out.set(t.id, bal / 100);
    });
  return out;
}

// ---------- Ordering ----------
export function moveItem<T>(list: T[], index: number, dir: -1 | 1): T[] {
  const j = index + dir;
  if (index < 0 || j < 0 || j >= list.length) return list;
  const next = [...list];
  [next[index], next[j]] = [next[j] as T, next[index] as T];
  return next;
}

// ---------- Trash ----------
const TRASH_KEY: Record<TrashType, "transactions" | "accounts" | "categories"> = {
  transaction: "transactions",
  account: "accounts",
  category: "categories",
};
export function moveToTrash(data: FinanceData, type: TrashType, id: string, now = new Date()) {
  const key = TRASH_KEY[type];
  const list = data[key] as { id: string }[];
  const item = list.find((x) => x.id === id);
  if (!item) return data;
  return {
    ...data,
    [key]: list.filter((x) => x.id !== id),
    trash: [
      ...data.trash,
      { id: uid(), type, deletedAt: now.toISOString(), item: item as TrashItem["item"] },
    ],
  } as FinanceData;
}
export function restoreFromTrash(data: FinanceData, trashId: string) {
  const t = data.trash.find((x) => x.id === trashId);
  if (!t) return data;
  const key = TRASH_KEY[t.type];
  const list = data[key] as { id: string }[];
  return {
    ...data,
    [key]: list.some((x) => x.id === t.item.id) ? list : [...list, t.item],
    trash: data.trash.filter((x) => x.id !== trashId),
  } as FinanceData;
}
export const deleteForever = (data: FinanceData, trashId: string): FinanceData => ({
  ...data,
  trash: data.trash.filter((x) => x.id !== trashId),
});
export const trashDaysLeft = (t: TrashItem, now = new Date()) =>
  Math.max(0, TRASH_DAYS - Math.floor((now.getTime() - Date.parse(t.deletedAt)) / 86400000));
/** Permanently remove trash older than TRASH_DAYS. */
export function purgeTrash(data: FinanceData, now = new Date()) {
  const keep = data.trash.filter(
    (t) => now.getTime() - Date.parse(t.deletedAt) < TRASH_DAYS * 86400000,
  );
  return keep.length === data.trash.length ? data : { ...data, trash: keep };
}
export const isPin = (p: string) => /^\d{4}$/.test(p);

// ---------- Search ----------
export function searchAll(data: FinanceData, q: string) {
  const s = q.trim().toLowerCase();
  if (!s) return { transactions: [], accounts: [], categories: [] };
  const has = (v?: string) => !!v && v.toLowerCase().includes(s);
  const accName = (id?: string) => data.accounts.find((a) => a.id === id)?.name;
  return {
    accounts: data.accounts.filter((a) => has(a.name) || has(a.lender)),
    categories: data.categories.filter(
      (c) => has(c.name) || c.subcategories.some((x) => has(x.name)),
    ),
    transactions: data.transactions
      .filter(
        (t) =>
          has(t.description) ||
          has(t.comment) ||
          has(t.borrower) ||
          has(t.purpose) ||
          has(accName(t.accountId)) ||
          has(accName(t.toAccountId)) ||
          has(accName(t.personAccountId)) ||
          t.tags.some(has) ||
          t.splits.some((x) => has(categoryLabel(data, x))),
      )
      .sort((a, b) => b.date.localeCompare(a.date)),
  };
}

// ---------- Reports ----------
export function monthlyReport(data: FinanceData, monthKey: string) {
  const txs = data.transactions.filter(
    (t) => t.date.startsWith(monthKey) && includedTransaction(data, t),
  );
  const income = incomeTotal(data, txs);
  const spending = spendingBreakdown(data, txs);
  const spent = spending.reduce((s, b) => s + cents(b.total), 0) / 100;
  const byPurpose = new Map<string, number>();
  for (const t of txs)
    if (t.kind === "expense") {
      const k = t.purpose || "No purpose";
      byPurpose.set(k, (byPurpose.get(k) ?? 0) - cents(signed(t)));
    }
  const lent = txs.filter((t) => t.kind === "lent").reduce((s, t) => s + cents(t.amount), 0) / 100;
  const collected =
    txs.filter((t) => t.kind === "collection").reduce((s, t) => s + cents(t.amount), 0) / 100;
  return {
    income,
    spent,
    net: (cents(income) - cents(spent)) / 100,
    lent,
    collected,
    spending,
    byPurpose: [...byPurpose]
      .map(([name, c]) => ({ name, total: c / 100 }))
      .sort((a, b) => b.total - a.total),
    count: txs.length,
  };
}

// ---------- Import from other apps (CSV) ----------
function parseCsvRows(text: string) {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i] as string;
    if (q) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') q = false;
      else cell += ch;
    } else if (ch === '"') q = true;
    else if (ch === ",") {
      row.push(cell);
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += ch;
  }
  if (cell || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim()));
}

/**
 * Import a CSV from another app. Needs Date, Description and Amount columns
 * (negative or a Type of expense/debit = money out). Optional Category, Subcategory, Account, Notes.
 * Unknown categories and accounts are created; rows go into `fallbackAccountId` when no account matches.
 */
export function importCsv(data: FinanceData, text: string, fallbackAccountId: string) {
  const rows = parseCsvRows(text);
  const head = (rows.shift() ?? []).map((h) => h.trim().toLowerCase());
  const col = (...names: string[]) => head.findIndex((h) => names.includes(h));
  const iDate = col("date");
  const iDesc = col("description", "desc", "payee", "memo", "name");
  const iAmt = col("amount", "total", "value");
  if (iDate < 0 || iDesc < 0 || iAmt < 0)
    throw new Error("The file needs Date, Description and Amount columns.");
  const iType = col("type", "kind");
  const iCat = col("category");
  const iSub = col("subcategory", "sub-category");
  const iAcc = col("account");
  const iNote = col("notes", "note", "comment", "comments");
  const categories = data.categories.map((c) => ({ ...c, subcategories: [...c.subcategories] }));
  const accounts = [...data.accounts];
  const txs: Transaction[] = [];
  let skipped = 0;
  for (const r of rows) {
    const get = (i: number) => (i >= 0 ? (r[i] ?? "").trim() : "");
    const raw = Number(get(iAmt).replace(/[^0-9.-]/g, ""));
    const d = new Date(get(iDate));
    if (!Number.isFinite(raw) || raw === 0 || Number.isNaN(d.getTime())) {
      skipped++;
      continue;
    }
    const type = get(iType).toLowerCase();
    const isIncome = type ? /income|credit|deposit/.test(type) : raw > 0;
    const accName = get(iAcc);
    let acc = accName
      ? accounts.find((a) => a.name.toLowerCase() === accName.toLowerCase())
      : undefined;
    if (accName && !acc) {
      acc = { id: uid(), name: accName, type: "checking", openingBalance: 0 };
      accounts.push(acc);
    }
    const accountId = acc?.id ?? fallbackAccountId;
    if (!accountId) {
      skipped++;
      continue;
    }
    const catName = get(iCat) || (isIncome ? "Income" : "Uncategorized");
    let cat = categories.find((c) => c.name.toLowerCase() === catName.toLowerCase());
    if (!cat) {
      cat = { id: uid(), name: catName, subcategories: [] };
      categories.push(cat);
    }
    const subName = get(iSub);
    let sub = subName
      ? cat.subcategories.find((x) => x.name.toLowerCase() === subName.toLowerCase())
      : undefined;
    if (subName && !sub) {
      sub = { id: uid(), name: subName };
      cat.subcategories.push(sub);
    }
    const amount = Math.abs(cents(raw)) / 100;
    const note = get(iNote);
    txs.push({
      id: uid(),
      accountId,
      date: new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()))
        .toISOString()
        .slice(0, 10),
      description: get(iDesc) || "Imported",
      kind: isIncome ? "income" : "expense",
      amount,
      splits: [{ categoryId: cat.id, ...(sub ? { subcategoryId: sub.id } : {}), amount }],
      tags: ["imported"],
      ...(note ? { comment: note } : {}),
    });
  }
  return {
    data: { ...data, accounts, categories, transactions: [...data.transactions, ...txs] },
    added: txs.length,
    skipped,
  };
}

/** Add a Ledgerly backup's records to current data without replacing anything (skips ids already present). */
export function mergeBackup(data: FinanceData, other: FinanceData): FinanceData {
  const add = <T extends { id: string }>(a: T[], b: T[]) => {
    const ids = new Set(a.map((x) => x.id));
    return [...a, ...b.filter((x) => !ids.has(x.id))];
  };
  return {
    ...data,
    accounts: add(data.accounts, other.accounts),
    categories: add(data.categories, other.categories),
    transactions: add(data.transactions, other.transactions),
    debts: add(data.debts, other.debts),
    stock: add(data.stock, other.stock),
    recurring: add(data.recurring, other.recurring),
    purposes: [...new Set([...data.purposes, ...other.purposes])],
    budgets: [
      ...data.budgets,
      ...other.budgets.filter((b) => !data.budgets.some((x) => x.categoryId === b.categoryId)),
    ],
  };
}

// ---------- PIN & account adjustments ----------
export async function hashPin(pin: string): Promise<string> {
  const input = `ledgerly-pin:${pin}`;
  if (typeof globalThis.crypto !== "undefined" && globalThis.crypto.subtle) {
    const bytes = new TextEncoder().encode(input);
    const digest = await globalThis.crypto.subtle.digest("SHA-256", bytes);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  }
  // Fallback deterministic digest when Web Crypto subtle is unavailable (e.g., non-HTTPS local preview)
  let h1 = 0x811c9dc5;
  let h2 = 0xdeadbeef;
  for (let i = 0; i < input.length; i++) {
    const c = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ (c + i), 0x85ebca6b) >>> 0;
  }
  return `fb-${h1.toString(16).padStart(8, "0")}${h2.toString(16).padStart(8, "0")}`;
}

export async function verifyPin(pin: string, pinHash: string): Promise<boolean> {
  if (!isPin(pin) || !pinHash) return false;
  return (await hashPin(pin)) === pinHash;
}

export function updateAccountOpeningBalance(
  data: FinanceData,
  accountId: string,
  openingBalance: number,
): FinanceData {
  if (!Number.isFinite(openingBalance)) return data;
  const rounded = Math.round(openingBalance * 100) / 100;
  return {
    ...data,
    accounts: data.accounts.map((a) =>
      a.id === accountId
        ? {
            ...a,
            openingBalance: a.type === "payable" ? -Math.abs(rounded) : rounded,
          }
        : a,
    ),
  };
}

export function renamePurpose(data: FinanceData, oldName: string, newName: string): FinanceData {
  const next = newName.trim();
  if (!next || next === oldName) return data;
  const duplicate = data.purposes.some(
    (p) => p !== oldName && p.toLowerCase() === next.toLowerCase(),
  );
  const purposes = duplicate
    ? data.purposes.filter((p) => p !== oldName)
    : data.purposes.map((p) => (p === oldName ? next : p));
  return {
    ...data,
    purposes,
    transactions: data.transactions.map((t) =>
      t.purpose === oldName ? { ...t, purpose: next } : t,
    ),
  };
}

export function renameTag(data: FinanceData, oldTag: string, newTag: string): FinanceData {
  const next = newTag.trim().toLowerCase();
  if (!next || next === oldTag) return data;
  const replaceList = (list: string[]) => [
    ...new Set(list.map((g) => (g === oldTag ? next : g)).filter(Boolean)),
  ];
  return {
    ...data,
    transactions: data.transactions.map((t) => ({
      ...t,
      tags: replaceList(t.tags),
      splits: t.splits.map((s) => (s.tags ? { ...s, tags: replaceList(s.tags) } : s)),
    })),
  };
}

export function isAutoBackupDue(settings: AppSettings, now = new Date()): boolean {
  if (!settings.autoBackupEnabled) return false;
  const freq = settings.autoBackupFrequency ?? "daily";
  if (freq === "on_change") return false;
  if (!settings.lastAutoBackupAt) return true;
  const lastMs = Date.parse(settings.lastAutoBackupAt);
  if (Number.isNaN(lastMs)) return true;
  const intervalMs = (freq === "weekly" ? 7 : 1) * 86_400_000;
  return now.getTime() - lastMs >= intervalMs;
}

export function filterTransactionsByDateRange(
  txs: Transaction[],
  startDate?: string,
  endDate?: string,
): Transaction[] {
  return txs.filter((t) => {
    if (startDate && t.date < startDate) return false;
    if (endDate && t.date > endDate) return false;
    return true;
  });
}

export function debtAndLentTotals(data: FinanceData) {
  let debtBorrowed = 0;
  let lent = 0;
  const accountIds = new Set(data.accounts.map((a) => a.id));
  for (const d of data.debts) {
    debtBorrowed += cents(debtRemaining(data, d.id, true));
  }
  for (const a of data.accounts) {
    if (a.includeInTotal === false) continue;
    const bal = cents(accountBalance(data, a.id, true));
    if (a.type === "payable" || a.type === "loan") {
      if (bal < 0) debtBorrowed += -bal;
    } else if (a.type === "person") {
      if (bal > 0) lent += bal;
      else if (bal < 0) debtBorrowed += -bal;
    } else if (a.type === "receivable" && bal > 0) {
      lent += bal;
    }
  }
  for (const t of data.transactions) {
    if (
      t.kind === "lent" &&
      (!t.personAccountId || !accountIds.has(t.personAccountId)) &&
      includedTransaction(data, t)
    ) {
      lent += cents(lentRemaining(data, t.id));
    }
  }
  return { debtBorrowed: debtBorrowed / 100, lent: lent / 100 };
}

export function buildCollectAllTransactions(
  data: FinanceData,
  person: Account,
  params: { date: string; toAccountId: string; amount: number; comment?: string },
): Transaction[] {
  const trimmedComment = params.comment?.trim();
  const outstanding = data.transactions
    .map((t, i) => ({ t, i, rem: cents(lentRemaining(data, t.id, person.id)) }))
    .filter((x) => x.rem > 0)
    .sort((a, b) => a.t.date.localeCompare(b.t.date) || a.i - b.i);

  let remainingCents = cents(params.amount);
  const created: Transaction[] = [];

  for (const { t, rem } of outstanding) {
    if (remainingCents <= 0) break;
    const takeCents = Math.min(rem, remainingCents);
    created.push({
      id: uid(),
      accountId: params.toAccountId,
      date: params.date,
      description: `Collection — ${person.name}`,
      kind: "collection",
      amount: takeCents / 100,
      splits: [],
      tags: [],
      lentId: t.id,
      personAccountId: person.id,
      borrower: person.name,
      ...(trimmedComment ? { comment: trimmedComment } : {}),
      includeInTotal: t.includeInTotal !== false,
    });
    remainingCents -= takeCents;
  }

  if (remainingCents > 0) {
    created.push({
      id: uid(),
      accountId: params.toAccountId,
      date: params.date,
      description: `Collection — ${person.name}`,
      kind: "collection",
      amount: remainingCents / 100,
      splits: [],
      tags: [],
      personAccountId: person.id,
      borrower: person.name,
      ...(trimmedComment ? { comment: trimmedComment } : {}),
      includeInTotal: person.includeInTotal !== false,
    });
  }

  return created;
}
