<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Finance app
- All app data persists in browser localStorage via `src/lib/finance-store.tsx` (user requirement; no backend). Read it only after hydration (`ready`) to avoid SSR mismatches.
- Money math lives in pure functions in `src/lib/finance.ts`, computed in integer cents; balances, debt remaining and net worth are derived, never stored. Tests: `src/test/finance.test.ts`.
- Every transaction stores `splits[]`; categorized transactions must sum exactly to their total, while transfers use an empty array and one source/destination record to prevent double-counting.
- Account balances remain actual ledger balances; aggregate balances ignore excluded accounts and transactions, and debt totals use included signed linked payments to keep exclusions and overrides consistent.
- Optional account/transaction fields default to legacy behavior; merge saved data over `emptyData()` so newly introduced collections survive older browser records.
- Refund/reimbursement spending uses signed direction; tag drill-down allocates each split equally across distinct tags in integer cents so tag totals reconcile.
- Lending is a "lent" transaction (borrower, no splits); collections are "collection" transactions with lentId into any account. Pending lent counts as an asset in net worth; "receivable" account type is legacy-only. Inventory is persisted alongside finance data and quantities cannot go below zero.

- Quick refunds/reimbursements link originalExpenseId and spread the amount across the expense splits proportionally in cents; total returned cannot exceed the expense.
- Storage key `ledgerly:data:v1` must never change; loads go through `normalizeData` (keeps unknown fields, fills missing collections), unreadable data is never overwritten, and the previous raw copy is kept in `ledgerly:data:v1:previous` so updates can't wipe user data.
- Full backup/restore lives on `/settings`.
- Purpose options live in `FinanceData.purposes` (defaults via `emptyData`); splits may carry their own `tags`, and the transaction's `tags` holds the union so filters keep working.
- Deletes go through `useConfirm()` (`ConfirmDialog.tsx`), never `window.confirm`, for a consistent in-app modal.
- Account ledger page is `accounts_.$accountId.tsx` (un-nested so `/accounts` needs no Outlet); mobile bottom nav lives in AppShell.
