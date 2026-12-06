/*
# Add demo fixed-payout trading

1. Plain-English explanation
This adds a separate demo-only trade flow for stake-based predictions. A user chooses BUY or SELL and risks a KES stake. The server decides the simulated result, updates only the user's demo balance, and records the outcome for history.

2. New Tables
- `demo_payout_trades`: owner-scoped records of demo payout trades.
- `id`: unique trade identifier.
- `account_id`: the demo account used.
- `user_id`: authenticated owner, filled from the session.
- `symbol`: market symbol selected for the prediction.
- `side`: BUY or SELL direction.
- `stake`: amount risked in KES.
- `outcome`: WIN or LOSS decided by the server.
- `profit`: profit earned on a win, or zero on a loss.
- `total_return`: stake plus profit on a win, or zero on a loss.
- `created_at`: time the result was recorded.

3. Modified behavior
- `execute_demo_payout(...)` atomically locks and validates the caller's demo account.
- The simulation uses an 80% win probability and a 90% winning profit rate, so a KES 200 winning stake earns KES 180 profit and returns KES 380 in total.
- Real accounts cannot call or use this function.
- The existing market-order flow remains available and unchanged.

4. Security
- Row level security is enabled on `demo_payout_trades`.
- Authenticated users can only read their own records.
- Browser inserts, updates, and deletes are denied; the SECURITY DEFINER function is the only write path.
- Function execution is revoked from PUBLIC and anon and granted only to authenticated users.
- The caller is always derived from `auth.uid()` and the account is rechecked inside the locked transaction.

5. Important notes
- This is a virtual demo simulation only, not a real-money trading promise or financial outcome.
- The outcome and balance update happen together on the server so the browser cannot award itself a win.
*/

CREATE TABLE IF NOT EXISTS demo_payout_trades (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id uuid NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  symbol text NOT NULL REFERENCES markets(symbol),
  side text NOT NULL CHECK (side IN ('buy', 'sell')),
  stake numeric(20, 2) NOT NULL CHECK (stake > 0),
  outcome text NOT NULL CHECK (outcome IN ('win', 'loss')),
  profit numeric(20, 2) NOT NULL DEFAULT 0 CHECK (profit >= 0),
  total_return numeric(20, 2) NOT NULL DEFAULT 0 CHECK (total_return >= 0),
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE demo_payout_trades ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON demo_payout_trades TO authenticated;

DROP POLICY IF EXISTS "Users can view own demo payout trades" ON demo_payout_trades;
CREATE POLICY "Users can view own demo payout trades"
ON demo_payout_trades FOR SELECT
TO authenticated
USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Demo payout trades cannot be inserted directly" ON demo_payout_trades;
CREATE POLICY "Demo payout trades cannot be inserted directly"
ON demo_payout_trades FOR INSERT
TO authenticated
WITH CHECK (false);

DROP POLICY IF EXISTS "Demo payout trades cannot be updated directly" ON demo_payout_trades;
CREATE POLICY "Demo payout trades cannot be updated directly"
ON demo_payout_trades FOR UPDATE
TO authenticated
USING (false)
WITH CHECK (false);

DROP POLICY IF EXISTS "Demo payout trades cannot be deleted directly" ON demo_payout_trades;
CREATE POLICY "Demo payout trades cannot be deleted directly"
ON demo_payout_trades FOR DELETE
TO authenticated
USING (false);

CREATE OR REPLACE FUNCTION execute_demo_payout(
  p_account_id uuid,
  p_symbol text,
  p_side text,
  p_stake numeric
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_account accounts;
  v_outcome text;
  v_profit numeric(20, 2);
  v_total_return numeric(20, 2);
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  IF p_side NOT IN ('buy', 'sell') THEN
    RAISE EXCEPTION 'Invalid side';
  END IF;

  IF p_stake IS NULL OR p_stake < 1 OR p_stake > 1000000 THEN
    RAISE EXCEPTION 'Invalid stake';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM markets WHERE symbol = p_symbol) THEN
    RAISE EXCEPTION 'Market not found';
  END IF;

  SELECT * INTO v_account
  FROM accounts
  WHERE id = p_account_id
    AND user_id = v_user_id
    AND mode = 'demo'
  FOR UPDATE;

  IF NOT FOUND OR v_account.status <> 'active' THEN
    RAISE EXCEPTION 'Demo account is not active';
  END IF;

  IF v_account.balance < round(p_stake, 2) THEN
    RAISE EXCEPTION 'Insufficient demo funds';
  END IF;

  v_outcome := CASE WHEN random() < 0.80 THEN 'win' ELSE 'loss' END;
  v_profit := CASE WHEN v_outcome = 'win' THEN round(p_stake * 0.90, 2) ELSE 0 END;
  v_total_return := CASE WHEN v_outcome = 'win' THEN round(p_stake + v_profit, 2) ELSE 0 END;

  UPDATE accounts
  SET balance = balance - round(p_stake, 2)
  WHERE id = p_account_id;

  IF v_outcome = 'win' THEN
    UPDATE accounts
    SET balance = balance + v_total_return
    WHERE id = p_account_id;
  END IF;

  INSERT INTO demo_payout_trades (account_id, symbol, side, stake, outcome, profit, total_return)
  VALUES (p_account_id, p_symbol, p_side, round(p_stake, 2), v_outcome, v_profit, v_total_return);

  INSERT INTO transactions (account_id, kind, amount, description)
  VALUES (
    p_account_id,
    'trade',
    CASE WHEN v_outcome = 'win' THEN v_profit ELSE -round(p_stake, 2) END,
    format('DEMO %s %s %s · %s', upper(p_side), p_symbol, upper(v_outcome), CASE WHEN v_outcome = 'win' THEN v_profit ELSE round(p_stake, 2) END)
  );

  RETURN jsonb_build_object(
    'outcome', v_outcome,
    'stake', round(p_stake, 2),
    'profit', v_profit,
    'total_return', v_total_return
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION execute_demo_payout(uuid, text, text, numeric) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION execute_demo_payout(uuid, text, text, numeric) TO authenticated;