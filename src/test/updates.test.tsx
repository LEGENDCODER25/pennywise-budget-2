import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from "@tanstack/react-router";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ConfirmProvider } from "@/components/finance/ConfirmDialog";
import { dataBackupFingerprint } from "@/lib/backup";
import {
  accountBalance,
  debtAndLentTotals,
  emptyData,
  filterTransactionsByDateRange,
  hashPin,
  isAutoBackupDue,
  LENT_CATEGORY_ID,
  netWorth,
  renamePurpose,
  renameTag,
  spendingBreakdown,
  updateAccountOpeningBalance,
  verifyPin,
  type FinanceData,
} from "@/lib/finance";
import { FinanceProvider } from "@/lib/finance-store";
import { Route as DashboardRoute } from "@/routes/index";
import { Route as AccountsRoute } from "@/routes/accounts";
import { Route as AccountLedgerRoute } from "@/routes/accounts_.$accountId";
import { Route as CategoriesRoute } from "@/routes/categories";
import { Route as SettingsRoute } from "@/routes/settings";
import { Route as TransactionsRoute } from "@/routes/transactions";

const STORAGE_KEY = "ledgerly:data:v1";

if (typeof globalThis.ResizeObserver === "undefined") {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
}

function seedStorage(data: FinanceData) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
}

function renderRoute(initialPath: string) {
  const queryClient = new QueryClient();
  const rootRoute = createRootRoute({
    component: () => (
      <FinanceProvider>
        <ConfirmProvider>
          <Outlet />
        </ConfirmProvider>
      </FinanceProvider>
    ),
  });
  const testTree = rootRoute.addChildren([
    createRoute({
      getParentRoute: () => rootRoute,
      path: "/",
      component: DashboardRoute.options.component ?? (() => null),
    }),
    createRoute({
      getParentRoute: () => rootRoute,
      path: "/transactions",
      component: TransactionsRoute.options.component ?? (() => null),
    }),
    createRoute({
      getParentRoute: () => rootRoute,
      path: "/accounts",
      component: AccountsRoute.options.component ?? (() => null),
    }),
    createRoute({
      getParentRoute: () => rootRoute,
      path: "/accounts/$accountId",
      component: AccountLedgerRoute.options.component ?? (() => null),
    }),
    createRoute({
      getParentRoute: () => rootRoute,
      path: "/categories",
      component: CategoriesRoute.options.component ?? (() => null),
    }),
    createRoute({
      getParentRoute: () => rootRoute,
      path: "/settings",
      component: SettingsRoute.options.component ?? (() => null),
    }),
  ]);
  const router = createRouter({
    routeTree: testTree,
    context: { queryClient },
    history: createMemoryHistory({ initialEntries: [initialPath] }),
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}

describe("Finance logic updates", () => {
  it("hashes and verifies 4-digit PINs", async () => {
    const hash = await hashPin("1234");
    expect(await verifyPin("1234", hash)).toBe(true);
    expect(await verifyPin("9999", hash)).toBe(false);
    expect(await verifyPin("12", hash)).toBe(false);
  });

  it("recalculates account balance when updating opening balance", () => {
    const d: FinanceData = {
      ...emptyData(),
      accounts: [{ id: "cc1", name: "Visa", type: "credit", openingBalance: -100 }],
      transactions: [
        {
          id: "t1",
          accountId: "cc1",
          date: "2026-12-01",
          description: "Groceries",
          kind: "expense",
          amount: 50,
          splits: [{ categoryId: "c1", amount: 50 }],
          tags: [],
        },
      ],
    };
    expect(accountBalance(d, "cc1")).toBe(-150);
    const updated = updateAccountOpeningBalance(d, "cc1", -250);
    expect(accountBalance(updated, "cc1")).toBe(-300);
  });

  it("renames purposes and tags across transactions", () => {
    const d: FinanceData = {
      ...emptyData(),
      purposes: ["Personal", "Work"],
      transactions: [
        {
          id: "t1",
          accountId: "a1",
          date: "2026-12-01",
          description: "Lunch",
          kind: "expense",
          amount: 20,
          splits: [{ categoryId: "c1", amount: 20, tags: ["office"] }],
          tags: ["office"],
          purpose: "Work",
        },
      ],
    };
    const pRenamed = renamePurpose(d, "Work", "Business");
    expect(pRenamed.purposes).toEqual(["Personal", "Business"]);
    expect(pRenamed.transactions[0]?.purpose).toBe("Business");

    const tRenamed = renameTag(pRenamed, "office", "team");
    expect(tRenamed.transactions[0]?.tags).toEqual(["team"]);
    expect(tRenamed.transactions[0]?.splits[0]?.tags).toEqual(["team"]);
  });

  it("evaluates auto-backup schedule for daily, weekly, and on_change", () => {
    const now = new Date("2026-12-10T12:00:00Z");
    expect(isAutoBackupDue({ language: "en", autoBackupEnabled: false }, now)).toBe(false);
    expect(
      isAutoBackupDue(
        { language: "en", autoBackupEnabled: true, autoBackupFrequency: "daily" },
        now,
      ),
    ).toBe(true);
    expect(
      isAutoBackupDue(
        {
          language: "en",
          autoBackupEnabled: true,
          autoBackupFrequency: "daily",
          lastAutoBackupAt: "2026-12-10T06:00:00Z",
        },
        now,
      ),
    ).toBe(false);
    expect(
      isAutoBackupDue(
        {
          language: "en",
          autoBackupEnabled: true,
          autoBackupFrequency: "weekly",
          lastAutoBackupAt: "2026-12-02T12:00:00Z",
        },
        now,
      ),
    ).toBe(true);
    expect(
      isAutoBackupDue(
        { language: "en", autoBackupEnabled: true, autoBackupFrequency: "on_change" },
        now,
      ),
    ).toBe(false);
  });

  it("ignores lastAutoBackupAt in dataBackupFingerprint to avoid loops", () => {
    const a = emptyData();
    const b: FinanceData = {
      ...a,
      settings: { ...a.settings, lastAutoBackupAt: "2026-12-10T00:00:00Z" },
    };
    expect(dataBackupFingerprint(a)).toBe(dataBackupFingerprint(b));
  });
});

describe("UI updates", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("displays credit card statement & due dates and allows PIN-protected opening balance edits", async () => {
    const pinHash = await hashPin("4321");
    seedStorage({
      ...emptyData(),
      settings: { language: "en", pinHash },
      accounts: [
        {
          id: "cc-1",
          name: "Sapphire",
          type: "credit",
          openingBalance: -200,
          statementDay: 5,
          dueDay: 25,
        },
      ],
      transactions: [
        {
          id: "tx-1",
          accountId: "cc-1",
          date: "2026-12-02",
          description: "Coffee",
          kind: "expense",
          amount: 25,
          splits: [{ categoryId: "c1", amount: 25 }],
          tags: [],
        },
      ],
    });

    renderRoute("/accounts/cc-1");

    await waitFor(() => {
      expect(screen.getByText("Credit card cycle dates")).toBeInTheDocument();
    });
    expect(screen.getByText(/Day 5 · next/)).toBeInTheDocument();
    expect(screen.getByText(/Day 25 · next/)).toBeInTheDocument();
    expect(screen.getByText("-$225.00")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Edit opening balance/i }));
    await waitFor(() => {
      expect(screen.getByText("Unlock opening balance")).toBeInTheDocument();
    });

    const pinInput = screen.getByLabelText("4-digit PIN");
    fireEvent.change(pinInput, { target: { value: "0000" } });
    fireEvent.click(screen.getByRole("button", { name: "Unlock" }));
    await waitFor(() => {
      expect(screen.getByText("Incorrect 4-digit PIN.")).toBeInTheDocument();
    });

    fireEvent.change(pinInput, { target: { value: "4321" } });
    fireEvent.click(screen.getByRole("button", { name: "Unlock" }));

    await waitFor(() => {
      expect(screen.getByText("Adjust opening balance")).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText("Opening balance"), { target: { value: "-500" } });
    fireEvent.click(screen.getByRole("button", { name: "Save balance" }));

    await waitFor(() => {
      expect(screen.getByText("-$525.00")).toBeInTheDocument();
    });
  });

  it("does not silently rename categories on blur and requires Save + confirmation", async () => {
    seedStorage({
      ...emptyData(),
      categories: [{ id: "cat-1", name: "Food", subcategories: [{ id: "sub-1", name: "Cafe" }] }],
    });

    renderRoute("/categories");

    const catInput = await screen.findByLabelText("Category name");
    fireEvent.change(catInput, { target: { value: "Dining" } });
    fireEvent.blur(catInput);

    const storedBefore = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") as FinanceData;
    expect(storedBefore.categories[0]?.name).toBe("Food");

    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => {
      expect(screen.getByText("Save changes?")).toBeInTheDocument();
    });

    const dialogButtons = screen.getAllByRole("button", { name: "Save" });
    fireEvent.click(dialogButtons[dialogButtons.length - 1] as HTMLElement);

    await waitFor(() => {
      const storedAfter = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") as FinanceData;
      expect(storedAfter.categories[0]?.name).toBe("Dining");
    });
  });

  it("saves auto-backup toggle and frequency in Settings", async () => {
    seedStorage(emptyData());
    renderRoute("/settings");

    const toggle = await screen.findByRole("switch", { name: "Auto-Backup" });
    fireEvent.click(toggle);

    const freq = screen.getByLabelText("Backup frequency");
    fireEvent.change(freq, { target: { value: "weekly" } });

    await waitFor(() => {
      const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") as FinanceData;
      expect(stored.settings.autoBackupEnabled).toBe(true);
      expect(stored.settings.autoBackupFrequency).toBe("weekly");
    });
  });

  it("calculates person account net lent/borrowed without net worth double counting and filters date ranges", () => {
    const d: FinanceData = {
      ...emptyData(),
      accounts: [
        { id: "chk", name: "Checking", type: "checking", openingBalance: 1000 },
        { id: "alice", name: "Alice", type: "person", openingBalance: 0 },
      ],
      debts: [
        {
          id: "d1",
          name: "Auto",
          lender: "CU",
          principal: 5000,
          interestRate: 4,
          minimumPayment: 200,
          startingBalance: 2000,
        },
      ],
      transactions: [
        {
          id: "l1",
          accountId: "chk",
          personAccountId: "alice",
          borrower: "Alice",
          date: "2026-12-01",
          description: "Lent to Alice",
          kind: "lent",
          amount: 200,
          splits: [],
          tags: [],
        },
        {
          id: "b1",
          accountId: "chk",
          personAccountId: "alice",
          borrower: "Alice",
          date: "2026-12-05",
          description: "Borrowed from Alice",
          kind: "borrow",
          amount: 50,
          splits: [],
          tags: [],
        },
      ],
    };

    expect(accountBalance(d, "chk")).toBe(850);
    expect(accountBalance(d, "alice")).toBe(150);
    expect(netWorth(d)).toEqual({ assets: 1000, liabilities: 2000, net: -1000 });
    expect(debtAndLentTotals(d)).toEqual({ debtBorrowed: 2000, lent: 150 });
    expect(filterTransactionsByDateRange(d.transactions, "2026-12-02", "2026-12-05")).toHaveLength(
      1,
    );
  });

  it("supports creating a person account via + inside Lent/Borrow transactions and lists them under that person", async () => {
    seedStorage({
      ...emptyData(),
      accounts: [{ id: "chk", name: "Checking", type: "checking", openingBalance: 1000 }],
    });

    renderRoute("/transactions");

    fireEvent.click(await screen.findByRole("button", { name: /Add transaction/i }));
    fireEvent.change(screen.getByLabelText("Transaction type"), { target: { value: "lent" } });

    fireEvent.click(screen.getByRole("button", { name: "Add new person account" }));
    fireEvent.change(screen.getByLabelText("New person name"), { target: { value: "Sam" } });
    fireEvent.click(screen.getByRole("button", { name: "Create" }));

    await waitFor(() => {
      expect(screen.getByTestId("person-net-summary")).toHaveTextContent(
        "Net balance with Sam: $0.00",
      );
    });

    fireEvent.change(screen.getByLabelText("Description"), { target: { value: "Trip advance" } });
    fireEvent.change(screen.getByLabelText("Total amount"), { target: { value: "120" } });
    fireEvent.click(screen.getByRole("button", { name: "Save transaction" }));

    await waitFor(() => {
      const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") as FinanceData;
      const sam = stored.accounts.find((a) => a.name === "Sam" && a.type === "person");
      expect(sam).toBeDefined();
      expect(stored.transactions[0]?.personAccountId).toBe(sam?.id);
    });
  });

  it("shows clean transaction rows with far-right amount and click-to-edit details", async () => {
    seedStorage({
      ...emptyData(),
      accounts: [{ id: "chk", name: "Checking", type: "checking", openingBalance: 500 }],
      categories: [{ id: "food", name: "Food", subcategories: [{ id: "gro", name: "Groceries" }] }],
      transactions: [
        {
          id: "t1",
          accountId: "chk",
          date: "2026-12-08",
          description: "Market",
          comment: "Weekly produce",
          kind: "expense",
          amount: 42.5,
          splits: [{ categoryId: "food", subcategoryId: "gro", amount: 42.5 }],
          tags: ["fresh"],
          purpose: "Household",
        },
      ],
    });

    renderRoute("/transactions");

    const rowTrigger = await screen.findByRole("button", { name: "Details for Market" });
    expect(rowTrigger).toHaveTextContent("2026-12-08");
    expect(rowTrigger).toHaveTextContent("Checking");
    expect(rowTrigger).toHaveTextContent("Food › Groceries");
    expect(rowTrigger).toHaveTextContent("Weekly produce");
    expect(rowTrigger).toHaveTextContent("-$42.50");
    expect(rowTrigger).not.toHaveTextContent("#fresh");
    expect(rowTrigger).not.toHaveTextContent("Household");

    fireEvent.click(rowTrigger);
    await waitFor(() => {
      expect(screen.getByText("Household")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Edit" })).toBeInTheDocument();
    });
  });

  it("shows brief Debt/Borrowed & Lent totals and custom date range stats on Dashboard", async () => {
    seedStorage({
      ...emptyData(),
      accounts: [
        { id: "chk", name: "Checking", type: "checking", openingBalance: 1000 },
        { id: "alice", name: "Alice", type: "person", openingBalance: 0 },
      ],
      categories: [{ id: "food", name: "Food", subcategories: [] }],
      debts: [
        {
          id: "d1",
          name: "Student Loan",
          lender: "Gov",
          principal: 4000,
          interestRate: 5,
          minimumPayment: 100,
          startingBalance: 2500,
        },
      ],
      transactions: [
        {
          id: "e1",
          accountId: "chk",
          date: "2026-11-15",
          description: "November dinner",
          kind: "expense",
          amount: 75,
          splits: [{ categoryId: "food", amount: 75 }],
          tags: [],
        },
        {
          id: "e2",
          accountId: "chk",
          date: "2026-12-05",
          description: "December lunch",
          kind: "expense",
          amount: 25,
          splits: [{ categoryId: "food", amount: 25 }],
          tags: [],
        },
        {
          id: "l1",
          accountId: "chk",
          personAccountId: "alice",
          borrower: "Alice",
          date: "2026-12-06",
          description: "Loan to Alice",
          kind: "lent",
          amount: 100,
          splits: [],
          tags: [],
        },
      ],
    });

    renderRoute("/");

    expect(await screen.findByTestId("total-debt-borrowed")).toHaveTextContent("$2,500.00");
    expect(screen.getByTestId("total-lent")).toHaveTextContent("$100.00");

    fireEvent.click(screen.getByRole("button", { name: "Between dates" }));
    fireEvent.change(screen.getByLabelText("Start date"), { target: { value: "2026-11-01" } });
    fireEvent.change(screen.getByLabelText("End date"), { target: { value: "2026-11-30" } });

    await waitFor(() => {
      expect(screen.getAllByText("$75.00").length).toBeGreaterThan(0);
      expect(screen.queryByText("$25.00")).not.toBeInTheDocument();
    });
  });

  it("supports Lent option inside Category dropdown for both single and split transactions", async () => {
    seedStorage({
      ...emptyData(),
      accounts: [
        { id: "chk", name: "Checking", type: "checking", openingBalance: 500 },
        { id: "abc", name: "abc", type: "person", openingBalance: 0 },
      ],
      categories: [{ id: "food", name: "Food", subcategories: [] }],
    });

    renderRoute("/transactions");

    // 1. Single transaction with Lent category
    fireEvent.click(await screen.findByRole("button", { name: /Add transaction/i }));
    fireEvent.change(screen.getByLabelText("Description"), { target: { value: "Coffee advance" } });
    fireEvent.change(screen.getByLabelText("Total amount"), { target: { value: "10" } });
    fireEvent.change(screen.getByLabelText("Category 1"), { target: { value: LENT_CATEGORY_ID } });
    fireEvent.change(screen.getByLabelText("Lent to person 1"), { target: { value: "abc" } });
    fireEvent.click(screen.getByRole("button", { name: "Save transaction" }));

    // 2. Split transaction with Food ($20) + Lent ($5 to abc)
    fireEvent.click(await screen.findByRole("button", { name: /Add transaction/i }));
    fireEvent.change(screen.getByLabelText("Description"), { target: { value: "Shared lunch" } });
    fireEvent.change(screen.getByLabelText("Total amount"), { target: { value: "25" } });
    fireEvent.click(screen.getByRole("button", { name: "Split (2+)" }));
    fireEvent.change(screen.getByLabelText("Category 1"), { target: { value: "food" } });
    fireEvent.change(screen.getByLabelText("Split amount 1"), { target: { value: "20" } });
    fireEvent.change(screen.getByLabelText("Category 2"), { target: { value: LENT_CATEGORY_ID } });
    fireEvent.change(screen.getByLabelText("Lent to person 2"), { target: { value: "abc" } });
    fireEvent.change(screen.getByLabelText("Split amount 2"), { target: { value: "5" } });
    fireEvent.click(screen.getByRole("button", { name: "Save transaction" }));

    await waitFor(() => {
      const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") as FinanceData;
      expect(stored.transactions).toHaveLength(2);
      expect(accountBalance(stored, "abc")).toBe(15);
      expect(accountBalance(stored, "chk")).toBe(465);
      expect(spendingBreakdown(stored)).toEqual([
        {
          categoryId: "food",
          name: "Food",
          total: 20,
          subs: [{ id: "", name: "General", total: 20 }],
        },
      ]);
    });
  });

  it("groups Lent/Borrow by Person Account on /accounts without loose transactions outside", async () => {
    seedStorage({
      ...emptyData(),
      accounts: [
        { id: "chk", name: "Checking", type: "checking", openingBalance: 500 },
        { id: "abc", name: "abc", type: "person", openingBalance: 0 },
        { id: "bcd", name: "bcd", type: "person", openingBalance: 0 },
      ],
      transactions: [
        {
          id: "t1",
          accountId: "chk",
          personAccountId: "abc",
          borrower: "abc",
          date: "2026-12-01",
          description: "Loan 1 to abc",
          kind: "lent",
          amount: 10,
          splits: [],
          tags: [],
        },
        {
          id: "t2",
          accountId: "chk",
          personAccountId: "abc",
          borrower: "abc",
          date: "2026-12-02",
          description: "Loan 2 to abc",
          kind: "lent",
          amount: 5,
          splits: [],
          tags: [],
        },
        {
          id: "t3",
          accountId: "chk",
          personAccountId: "bcd",
          borrower: "bcd",
          date: "2026-12-03",
          description: "Loan to bcd",
          kind: "lent",
          amount: 40,
          splits: [],
          tags: [],
        },
      ],
    });

    renderRoute("/accounts");

    const list = await screen.findByTestId("person-lent-borrow-list");
    expect(list).toHaveTextContent("abc");
    expect(list).toHaveTextContent("$15.00");
    expect(list).toHaveTextContent("2 transactions");
    expect(list).toHaveTextContent("bcd");
    expect(list).toHaveTextContent("$40.00");
    // Individual loose transaction descriptions should not appear on outer /accounts screen
    expect(list).not.toHaveTextContent("Loan 1 to abc");
    expect(list).not.toHaveTextContent("Loan 2 to abc");
  });

  it("supports both individual transaction Collect and Collect All inside a Person Account with receiving account, comment, and lentId linking", async () => {
    seedStorage({
      ...emptyData(),
      accounts: [
        { id: "chk", name: "Checking", type: "checking", openingBalance: 500 },
        { id: "cash", name: "Wallet", type: "cash", openingBalance: 20 },
        { id: "abc", name: "abc", type: "person", openingBalance: 0 },
      ],
      transactions: [
        {
          id: "l1",
          accountId: "chk",
          personAccountId: "abc",
          borrower: "abc",
          date: "2026-12-01",
          description: "First loan",
          kind: "lent",
          amount: 10,
          splits: [],
          tags: [],
        },
        {
          id: "l2",
          accountId: "chk",
          personAccountId: "abc",
          borrower: "abc",
          date: "2026-12-02",
          description: "Second loan",
          kind: "lent",
          amount: 5,
          splits: [],
          tags: [],
        },
      ],
    });

    renderRoute("/accounts/abc");

    await waitFor(() => {
      expect(screen.getByText("First loan")).toBeInTheDocument();
      expect(screen.getByText("Second loan")).toBeInTheDocument();
      expect(screen.getByText(/Net lent to abc · 2 transactions/)).toBeInTheDocument();
    });

    // Collect individual transaction ("Second loan" is sorted first by date desc)
    const collectButtons = screen.getAllByRole("button", { name: "Collect" });
    expect(collectButtons).toHaveLength(2);
    fireEvent.click(collectButtons[0] as HTMLElement);

    await waitFor(() => {
      expect(screen.getByLabelText("Receiving account")).toBeInTheDocument();
    });
    fireEvent.change(screen.getByLabelText("Receiving account"), { target: { value: "cash" } });
    fireEvent.change(screen.getByLabelText("Comment (optional)"), {
      target: { value: "Cash back for second" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Record Collection" }));

    await waitFor(() => {
      const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") as FinanceData;
      expect(accountBalance(stored, "abc")).toBe(10);
      expect(accountBalance(stored, "cash")).toBe(25);
      const col1 = stored.transactions.find((t) => t.kind === "collection");
      expect(col1?.lentId).toBe("l2");
      expect(col1?.comment).toBe("Cash back for second");
      expect(col1?.accountId).toBe("cash");
    });

    // Now use Collect All at the top for remaining $10
    fireEvent.click(screen.getByRole("button", { name: "Collect All" }));
    await waitFor(() => {
      expect(screen.getByText("Collect All — abc")).toBeInTheDocument();
    });
    fireEvent.change(screen.getByLabelText("Receiving account"), { target: { value: "chk" } });
    fireEvent.change(screen.getByLabelText("Comment (optional)"), {
      target: { value: "Settled remaining balance" },
    });
    const dialogCollectAllBtns = screen.getAllByRole("button", { name: "Collect All" });
    fireEvent.click(dialogCollectAllBtns[dialogCollectAllBtns.length - 1] as HTMLElement);

    await waitFor(() => {
      const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") as FinanceData;
      expect(accountBalance(stored, "abc")).toBe(0);
      expect(accountBalance(stored, "chk")).toBe(495);
      const collections = stored.transactions.filter((t) => t.kind === "collection");
      expect(collections).toHaveLength(2);
      const col2 = collections.find((t) => t.lentId === "l1");
      expect(col2?.amount).toBe(10);
      expect(col2?.accountId).toBe("chk");
      expect(col2?.comment).toBe("Settled remaining balance");
    });
  });
});
