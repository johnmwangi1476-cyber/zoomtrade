/*
# Add a server-side demo-only trade guard

1. Plain-English explanation
- Adds a protected trade action specifically for the DEMO auto-trader.
- The auto-trader may use the normal atomic trade engine only after the
  database confirms that the selected account belongs to the signed-in user
  and is a DEMO account.
- REAL accounts can never be used through this auto-trader action.

2. New function: `execute_demo_trade`
- Accepts the same symbol, side, quantity, and price values used by the
  existing trade engine.
- Derives the caller from `auth.uid()` and never trusts a user id from the
  browser.
- Locks and checks the selected account before forwarding the order to the
  existing `execute_trade` function.
- The existing engine continues to perform the final balance, holding,
  quantity, and transaction checks atomically.

3. Security
- The function is SECURITY DEFINER with a fixed public search path.
- Anonymous and public execution privileges are revoked.
- Only authenticated users can call it.
- The function rejects real accounts, suspended accounts, pending accounts,
  accounts owned by another user, and unauthenticated callers.

4. Important notes
- This is for simulated DEMO trading only and does not connect to a broker.
- No new table is created and no existing data is removed.
- The existing `execute_trade` action remains available for the normal trading
  window and continues to enforce its own account rules.
*/

CREATE OR REPLACE FUNCTION execute_demo_trade(
  p_account_id uuid,
  p_symbol text,
  p_side text,
  p_quantity numeric,
  p_price numeric
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_mode text;
  v_status text;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT mode, status
  INTO v_mode, v_status
  FROM accounts
  WHERE id = p_account_id
    AND user_id = v_user_id
  FOR UPDATE;

  IF NOT FOUND OR v_mode <> 'demo' OR v_status <> 'active' THEN
    RAISE EXCEPTION 'Demo account is not available';
  END IF;

  RETURN execute_trade(p_account_id, p_symbol, p_side, p_quantity, p_price);
END;
$$;

REVOKE EXECUTE ON FUNCTION execute_demo_trade(uuid, text, text, numeric, numeric) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION execute_demo_trade(uuid, text, text, numeric, numeric) TO authenticated;
