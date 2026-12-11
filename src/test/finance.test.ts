import { describe, expect, it } from "vitest";
import {
  accountBalance,
  debtRemaining,
  spendingBreakdown,
  tagBreakdown,
  incomeTotal,
  signed,
  validateTransfer,
  adjustStockQuantity,
  toCSV,
  emptyData,
  netWorth,
  validateSplits,
  lentRemaining,
  validateCollection,
  returnSplits,
  returnedAmount,
  validateReturn,
  type Transaction,
  type FinanceData,
} from "@/lib/finance";

function data(): FinanceData {
  return {
    ...emptyData(),
    accounts: [
      { id: "chk", name: "Checking", type: "checking", openingBalance: 1000 },
      { id: "cc", name: "Card", type: "credit", openingBalance: -200 },
    ],
    debts: [
      {
        id: "loan",
        name: "Car",
        lender: "Bank",
        principal: 10000,
        interestRate: 5,
        minimumPayment: 300,
        startingBalance: 5000,
      },
    ],
    transactions: [
      {
        id: "1",
        accountId: "chk",
        date: "2026-01-01",
        description: "Pay",
        kind: "income",
        amount: 500,
        splits: [{ categoryId: "c", amount: 500 }],
        tags: [],
      },
      {
        id: "2",
        accountId: "chk",
        date: "2026-01-02",
        description: "Loan",
        kind: "expense",
        amount: 300,
        splits: [{ categoryId: "c", amount: 300 }],
        tags: [],
        debtId: "loan",
      },
    ],
  };
}

describe("split validation", () => {
  it("accepts splits that add up to the total", () => {
    expect(
      validateSplits(100, [
        { categoryId: "a", amount: 60.1 },
        { categoryId: "b", amount: 39.9 },
      ]),
    ).toBeNull();
  });
  it("rejects splits that fall short of or exceed the total", () => {
    expect(validateSplits(100, [{ categoryId: "a", amount: 60 }])).toMatch(/unassigned/);
    expect(
      validateSplits(100, [
        { categoryId: "a", amount: 60 },
        { categoryId: "b", amount: 50 },
      ]),
    ).toMatch(/exceed/);
  });
});

describe("balances", () => {
  it("account balance is opening plus income minus expenses", () => {
    expect(accountBalance(data(), "chk")).toBe(1200);
  });
  it("linked loan payments reduce the debt's remaining balance", () => {
    expect(debtRemaining(data(), "loan")).toBe(4700);
  });
  it("net worth is account balances minus card balances and remaining debts", () => {
    expect(netWorth(data())).toEqual({ assets: 1200, liabilities: 4900, net: -3700 });
  });
});

describe("extended finance rules", () => {
  const fixture = (): FinanceData => ({
    ...data(),
    categories: [
      { id: "c", name: "Food", subcategories: [{ id: "groceries", name: "Groceries" }] },
    ],
    transactions: [
      {
        id: "expense",
        accountId: "chk",
        date: "2026-12-06",
        description: "Shop",
        kind: "expense",
        amount: 100,
        splits: [{ categoryId: "c", subcategoryId: "groceries", amount: 100 }],
        tags: ["home", "weekly"],
      },
    ],
  });
  it.each(["refund", "reimbursement"] as const)(
    "%s subtracts from spending and is not income",
    (kind) => {
      const d = fixture();
      d.transactions.push({
        id: "return",
        accountId: "chk",
        date: "2026-12-06",
        description: "Return",
        kind,
        amount: 20,
        splits: [{ categoryId: "c", subcategoryId: "groceries", amount: 20 }],
        tags: ["home", "weekly"],
        originalExpenseId: "expense",
      });
      expect(spendingBreakdown(d)[0]?.total).toBe(80);
      expect(incomeTotal(d)).toBe(0);
      expect(accountBalance(d, "chk")).toBe(920);
      expect(tagBreakdown(d, "c", "groceries")).toEqual([
        { name: "home", total: 40 },
        { name: "weekly", total: 40 },
      ]);
    },
  );
  it("tags reconcile to subcategory and category totals, including odd cents", () => {
    const d = fixture();
    const t = d.transactions[0];
    if (!t) throw new Error("Missing fixture");
    t.amount = 10.01;
    t.splits = [{ categoryId: "c", subcategoryId: "groceries", amount: 10.01 }];
    expect(tagBreakdown(d, "c", "groceries")).toEqual([
      { name: "home", total: 5.01 },
      { name: "weekly", total: 5 },
    ]);
    expect(spendingBreakdown(d)[0]?.subs[0]?.total).toBe(10.01);
  });
  it("lent subtracts from the account, collections add back and reduce the pending balance", () => {
    const d = fixture();
    const before = netWorth(d).net;
    const chk = accountBalance(d, "chk");
    d.transactions.push({
      id: "lend",
      accountId: "chk",
      date: "2026-12-01",
      description: "Lent to Sam",
      kind: "lent",
      amount: 200,
      splits: [],
      tags: [],
      borrower: "Sam",
    });
    expect(accountBalance(d, "chk")).toBe(chk - 200);
    expect(lentRemaining(d, "lend")).toBe(200);
    expect(netWorth(d).net).toBe(before);
    expect(incomeTotal(d)).toBe(0);
    expect(validateCollection(d, "lend", "cc", 50)).toBeNull();
    expect(validateCollection(d, "lend", "chk", 201)).toMatch(/exceeds/);
    d.transactions.push({
      id: "col",
      accountId: "cc",
      date: "2026-12-06",
      description: "Collection",
      kind: "collection",
      amount: 50,
      splits: [],
      tags: [],
      lentId: "lend",
    });
    expect(lentRemaining(d, "lend")).toBe(150);
    expect(accountBalance(d, "cc")).toBe(-150);
    expect(netWorth(d).net).toBe(before);
    expect(spendingBreakdown(d)[0]?.total).toBe(100);
    expect(validateTransfer(d, "chk", "chk", 10)).not.toBeNull();
  });
  it("quick refund splits proportionally and reduces category net spending", () => {
    const d = fixture();
    const exp: Transaction = {
      id: "e",
      accountId: "chk",
      date: "2026-12-01",
      description: "Shop",
      kind: "expense",
      amount: 30,
      splits: [
        { categoryId: "a", amount: 20 },
        { categoryId: "b", amount: 10 },
      ],
      tags: [],
    };
    d.transactions = [exp];
    const splits = returnSplits(exp, 10);
    expect(splits.map((s) => s.amount)).toEqual([6.67, 3.33]);
    d.transactions.push({
      id: "r",
      accountId: "chk",
      date: "2026-12-02",
      description: "Refund",
      kind: "refund",
      amount: 10,
      splits,
      tags: [],
      originalExpenseId: "e",
    });
    const totals = Object.fromEntries(spendingBreakdown(d).map((b) => [b.categoryId, b.total]));
    expect(totals).toEqual({ a: 13.33, b: 6.67 });
    expect(returnedAmount(d, "e")).toBe(10);
    expect(validateReturn(d, exp, 20)).toBeNull();
    expect(validateReturn(d, exp, 20.01)).not.toBeNull();
  });
  it("credit/debit overrides change a single transaction's balance direction", () => {
    const d = fixture();
    const t = d.transactions[0];
    if (!t) throw new Error("Missing fixture");
    t.direction = "credit";
    expect(signed(t)).toBe(100);
    expect(accountBalance(d, "chk")).toBe(1100);
    expect(spendingBreakdown(d)[0]?.total).toBe(-100);
    t.kind = "income";
    t.direction = "debit";
    expect(signed(t)).toBe(-100);
    expect(accountBalance(d, "chk")).toBe(900);
  });
  it("excluded transactions stay in actual balances but not overall balance or stats", () => {
    const d = fixture();
    const t = d.transactions[0];
    if (!t) throw new Error("Missing fixture");
    t.includeInTotal = false;
    expect(accountBalance(d, "chk")).toBe(900);
    expect(accountBalance(d, "chk", true)).toBe(1000);
    expect(spendingBreakdown(d)).toEqual([]);
    expect(netWorth(d).assets).toBe(1000);
  });
  it("excluded accounts do not contribute to overall balance or stats", () => {
    const d = fixture();
    const a = d.accounts[0];
    if (!a) throw new Error("Missing fixture");
    a.includeInTotal = false;
    expect(netWorth(d).assets).toBe(0);
    expect(spendingBreakdown(d)).toEqual([]);
    expect(accountBalance(d, "chk")).toBe(900);
  });
  it("inventory quick adjustments cannot create negative stock", () => {
    expect(adjustStockQuantity(2, 1)).toBe(3);
    expect(adjustStockQuantity(2, -1)).toBe(1);
    expect(adjustStockQuantity(0.5, -1)).toBe(0);
  });
});

import { normalizeData as _norm } from "@/lib/finance";
describe("saved data migration", () => {
  it("keeps existing records and adds missing collections", () => {
    const d = _norm({ accounts: [{ id: "a", name: "Cash" }], extra: 1 });
    expect(d.accounts).toHaveLength(1);
    expect(d.stock).toEqual([]);
    expect((d as unknown as Record<string, unknown>)["extra"]).toBe(1);
  });
  it("rejects non-objects", () => {
    expect(() => _norm("nope")).toThrow();
  });
});

describe("purposes and split tags", () => {
  it("gives older saved data the default purpose list but keeps a saved one", () => {
    expect(_norm({ accounts: [] }).purposes.length).toBeGreaterThan(0);
    expect(_norm({ purposes: ["Travel"] }).purposes).toEqual(["Travel"]);
  });
});
