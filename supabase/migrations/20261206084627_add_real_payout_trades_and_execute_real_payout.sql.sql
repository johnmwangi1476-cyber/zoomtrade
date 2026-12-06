/*
# Site-owned real-wallet fixed-payout engine

1. What this does
   The platform itself is the operator of the real account ("the house").
   There is no external broker connection: real fixed-payout trades are
   settled entirely inside the user's own real wallet, exactly like the
   demo engine already does. Money only ever moves inside this database.

2. New Tables
   - `real_payout_trades`
     - `id` (uuid, primary key)
     - `account_id` (uuid, the real account that placed the trade)
     - `user_id` (uuid, defaults to the signed-in user, owner of the row)
     - `symbol` (text, market traded)
     - `side` (text, 'buy' or 'sell')
     - `stake` (numeric, amount risked in KES)
     - `outcome` (text, 'win' or 'loss', decided server-side)
     - `profit` (numeric, 90% of stake on a win, 0 on a loss)
     - `total_return` (numeric, stake + profit on a win, 0 on a loss)
     - `created_at` (timestamp)

3. New Functions
   - `activate_my_real_account` (SECURITY DEFINER): switches the caller's own
     real account to 'active' when its balance is greater than zero. The real
     wallet stays locked until it has been funded, so trading cannot start
     from an empty, unverified wallet.
   - `execute_real_payout` (SECURITY DEFINER): settles one real fixed-payout
     trade against the caller's own real account. Validates the side, the
     stake (1 to 1,000,000), the market, and account ownership, locks the
     account row, checks the account is 'active' and holds enough funds,
     decides the outcome server-side (80% win chance, 90% profit on a win),
     updates the balance atomically, and writes one ledger row plus one
     transaction row. Returns the outcome as JSON.

4. Security
   - RLS enabled on `real_payout_trades`.
   - Direct INSERT/UPDATE/DELETE denied by policy; owners may SELECT their own
     rows only. Rows are written exclusively by the server function.
   - `GRANT SELECT` to `authenticated` for the owner-read policy to work.
   - Both functions: `REVOKE EXECUTE FROM PUBLIC, anon`, `GRANT EXECUTE TO
     authenticated`. Caller is derived from `auth.uid()`, never from
     parameters. `SET search_path = public`.
5. Notes
   - The demo engine (`execute_demo_payout`) is untouched. Real mode now uses
     the same mechanics on real funds held in the user's real wallet.
*/

CREATE TABLE IF NOT EXISTS real_payout_trades (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id uuid NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  user_id uuid NOT NULL DEFAULT auth.uid(),
  symbol text NOT NULL,
  side text NOT NULL,
  stake numeric NOT NULL,
  outcome text NOT NULL,
  profit numeric NOT NULL DEFAULT 0,
  total_return numeric NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE real_payout_trades ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON real_payout_trades TO authenticated;

DROP POLICY IF EXISTS "Users can view own real payout trades" ON real_payout_trades;
CREATE POLICY "Users can view own real payout trades"
ON real_payout_trades FOR SELECT
TO authenticated
USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Real payout trades cannot be inserted directly" ON real_payout_trades;
CREATE POLICY "Real payout trades cannot be inserted directly"
ON real_payout_trades FOR INSERT
TO authenticated
WITH CHECK (false);

DROP POLICY IF EXISTS "Real payout trades cannot be updated directly" ON real_payout_trades;
CREATE POLICY "Real payout trades cannot be updated directly"
ON real_payout_trades FOR UPDATE
TO authenticated
USING (false)
WITH CHECK (false);

DROP POLICY IF EXISTS "Real payout trades cannot be deleted directly" ON real_payout_trades;
CREATE POLICY "Real payout trades cannot be deleted directly"
ON real_payout_trades FOR DELETE
TO authenticated
USING (false);

CREATE OR REPLACE FUNCTION activate_my_real_account()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_account accounts;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT * INTO v_account
  FROM accounts
  WHERE user_id = auth.uid()
  AND mode = 'real'
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Real account not found';
  END IF;

  IF v_account.status = 'active' THEN
    RETURN jsonb_build_object('ok', true, 'status', 'active');
  END IF;

  IF v_account.balance <= 0 THEN
    RAISE EXCEPTION 'Real account has no funds yet';
  END IF;

  UPDATE accounts
  SET status = 'active'
  WHERE id = v_account.id;

  RETURN jsonb_build_object('ok', true, 'status', 'active');
END;
$$;

REVOKE EXECUTE ON FUNCTION activate_my_real_account() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION activate_my_real_account() TO authenticated;

CREATE OR REPLACE FUNCTION execute_real_payout(p_account_id uuid, p_symbol text, p_side text, p_stake numeric)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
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
  AND mode = 'real'
  FOR UPDATE;

  IF NOT FOUND OR v_account.status <> 'active' THEN
    RAISE EXCEPTION 'Real account is not active';
  END IF;

  IF v_account.balance < round(p_stake, 2) THEN
    RAISE EXCEPTION 'Insufficient real funds';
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

  INSERT INTO real_payout_trades (account_id, symbol, side, stake, outcome, profit, total_return)
  VALUES (p_account_id, p_symbol, p_side, round(p_stake, 2), v_outcome, v_profit, v_total_return);

  INSERT INTO transactions (account_id, kind, amount, description)
  VALUES (
    p_account_id,
    'trade',
    CASE WHEN v_outcome = 'win' THEN v_profit ELSE -round(p_stake, 2) END,
    format('REAL %s %s %s · %s', upper(p_side), p_symbol, upper(v_outcome), CASE WHEN v_outcome = 'win' THEN v_profit ELSE round(p_stake, 2) END)
  );

  RETURN jsonb_build_object(
    'outcome', v_outcome,
    'stake', round(p_stake, 2),
    'profit', v_profit,
    'total_return', v_total_return
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION execute_real_payout(uuid, text, text, numeric) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION execute_real_payout(uuid, text, text, numeric) TO authenticated;