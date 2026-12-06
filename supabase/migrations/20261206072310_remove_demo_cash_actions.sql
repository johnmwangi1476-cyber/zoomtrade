/*
# Remove demo deposit and withdrawal actions

1. Plain-English explanation
- Removes the demo Deposit and Withdraw feature at the user's request.
- The practice wallet remains available for trading with its existing balance.
- No account, transaction, holding, or trade records are deleted.

2. Changed objects
- Removes the unused `adjust_demo_cash(uuid, text, numeric)` server action.
- Existing account balances remain unchanged.
- Existing transaction history remains unchanged.

3. Security
- The previous restriction preventing direct browser balance edits remains in
  place. Account balances can still be changed by the approved trade execution
  action only.
- No tables, columns, or row-level security policies are removed.

4. Important notes
- Real deposits and withdrawals are still deferred until a real payment
  provider such as M-Pesa is connected.
- This migration is idempotent and safe to apply again.
*/

DROP FUNCTION IF EXISTS adjust_demo_cash(uuid, text, numeric);
