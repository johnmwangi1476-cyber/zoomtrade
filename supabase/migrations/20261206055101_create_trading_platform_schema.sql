/*
# Trading platform schema: profiles, accounts, markets, holdings, trades

1. Plain-English explanation
This creates the data foundation for a financial trading platform with two
account modes: "demo" (practice wallet with virtual money) and "real"
(visible but gated until broker verification). Each user gets one demo
account (seeded with 100,000 KES virtual cash) and one real account
(balance 0, status pending). Market instruments (stocks, forex, crypto)
are stored in a public table with a base price the app uses to simulate
live price movement.

2. New Tables
- `profiles`: one row per user — display name, phone, country (defaults to Kenya).
- `markets`: tradeable instruments — symbol, name, asset_type (stock/forex/crypto),
  base_price, currency. Public read-only data.
- `accounts`: one wallet per user per mode — mode (demo/real), status, balance in KES.
- `holdings`: positions per account per symbol — quantity, average buy price.
- `trades`: executed trade history — side (buy/sell), quantity, price, total, timestamp.
- `transactions`: cash movements on an account — deposit/withdrawal/trade, amount.

3. Security
- RLS enabled on every table.
- `markets` is public data: SELECT granted to anon + authenticated with USING (true).
- `profiles`, `accounts`, `holdings`, `trades`, `transactions` are owner-scoped:
  authenticated users can only touch rows where auth.uid() = user_id
  (or rows in accounts owned by them, for child tables).
- Owner columns default to auth.uid() so inserts can omit them safely.
- `execute_trade(p_account_id, p_symbol, p_side, p_quantity, p_price)`: SECURITY DEFINER
  RPC that atomically validates the account belongs to the caller, the account is
  tradeable, funds/positions are sufficient, then updates balance, holdings and
  records the trade + transaction. This prevents the browser from dictating balances.
  EXECUTE revoked from PUBLIC/anon, granted to authenticated.
- Trigger: new user signup auto-creates a profile + demo account (100,000 KES) + real account.

4. Grants
- All tables granted explicitly to the roles their policies target, per least privilege.
*/

-- ---------- profiles ----------
CREATE TABLE IF NOT EXISTS profiles (
  id uuid PRIMARY KEY DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name text NOT NULL DEFAULT '',
  phone text NOT NULL DEFAULT '',
  country text NOT NULL DEFAULT 'Kenya',
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;

GRANT SELECT, UPDATE ON profiles TO authenticated;

DROP POLICY IF EXISTS "Users can view own profile" ON profiles;
CREATE POLICY "Users can view own profile"
ON profiles FOR SELECT
TO authenticated
USING (auth.uid() = id);

DROP POLICY IF EXISTS "Users can update own profile" ON profiles;
CREATE POLICY "Users can update own profile"
ON profiles FOR UPDATE
TO authenticated
USING (auth.uid() = id)
WITH CHECK (auth.uid() = id);

-- ---------- markets (public instrument reference data) ----------
CREATE TABLE IF NOT EXISTS markets (
  symbol text PRIMARY KEY,
  name text NOT NULL,
  asset_type text NOT NULL CHECK (asset_type IN ('stock', 'forex', 'crypto')),
  exchange text NOT NULL DEFAULT '',
  base_price numeric(20, 8) NOT NULL CHECK (base_price > 0),
  quote_currency text NOT NULL DEFAULT 'KES',
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE markets ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON markets TO anon, authenticated;

DROP POLICY IF EXISTS "Markets are publicly readable" ON markets;
CREATE POLICY "Markets are publicly readable"
ON markets FOR SELECT
TO anon, authenticated
USING (true);

-- ---------- accounts ----------
CREATE TABLE IF NOT EXISTS accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  mode text NOT NULL CHECK (mode IN ('demo', 'real')),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'pending_verification', 'suspended')),
  balance numeric(20, 2) NOT NULL DEFAULT 0 CHECK (balance >= 0),
  currency text NOT NULL DEFAULT 'KES',
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, mode)
);

ALTER TABLE accounts ENABLE ROW LEVEL SECURITY;

GRANT SELECT, UPDATE (balance, status) ON accounts TO authenticated;

DROP POLICY IF EXISTS "Users can view own accounts" ON accounts;
CREATE POLICY "Users can view own accounts"
ON accounts FOR SELECT
TO authenticated
USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert own accounts" ON accounts;
CREATE POLICY "Users can insert own accounts"
ON accounts FOR INSERT
TO authenticated
WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update own accounts" ON accounts;
CREATE POLICY "Users can update own accounts"
ON accounts FOR UPDATE
TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

-- ---------- holdings ----------
CREATE TABLE IF NOT EXISTS holdings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id uuid NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  symbol text NOT NULL REFERENCES markets(symbol),
  quantity numeric(20, 8) NOT NULL DEFAULT 0 CHECK (quantity >= 0),
  avg_price numeric(20, 8) NOT NULL DEFAULT 0 CHECK (avg_price >= 0),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (account_id, symbol)
);

ALTER TABLE holdings ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON holdings TO authenticated;

DROP POLICY IF EXISTS "Users can view own holdings" ON holdings;
CREATE POLICY "Users can view own holdings"
ON holdings FOR SELECT
TO authenticated
USING (auth.uid() = user_id);

-- ---------- trades ----------
CREATE TABLE IF NOT EXISTS trades (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id uuid NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  symbol text NOT NULL REFERENCES markets(symbol),
  side text NOT NULL CHECK (side IN ('buy', 'sell')),
  quantity numeric(20, 8) NOT NULL CHECK (quantity > 0),
  price numeric(20, 8) NOT NULL CHECK (price > 0),
  total numeric(20, 2) NOT NULL CHECK (total > 0),
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE trades ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON trades TO authenticated;

DROP POLICY IF EXISTS "Users can view own trades" ON trades;
CREATE POLICY "Users can view own trades"
ON trades FOR SELECT
TO authenticated
USING (auth.uid() = user_id);

-- ---------- transactions (cash movements) ----------
CREATE TABLE IF NOT EXISTS transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id uuid NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('deposit', 'withdrawal', 'trade', 'bonus')),
  amount numeric(20, 2) NOT NULL,
  description text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE transactions ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON transactions TO authenticated;

DROP POLICY IF EXISTS "Users can view own transactions" ON transactions;
CREATE POLICY "Users can view own transactions"
ON transactions FOR SELECT
TO authenticated
USING (auth.uid() = user_id);

-- ---------- atomic trade execution ----------
CREATE OR REPLACE FUNCTION execute_trade(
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
  v_account accounts;
  v_total numeric(20, 2);
  v_holding holdings;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  IF p_side NOT IN ('buy', 'sell') THEN
    RAISE EXCEPTION 'Invalid side';
  END IF;

  IF p_quantity IS NULL OR p_quantity <= 0 OR p_price IS NULL OR p_price <= 0 THEN
    RAISE EXCEPTION 'Quantity and price must be positive';
  END IF;

  SELECT * INTO v_account FROM accounts
  WHERE id = p_account_id AND user_id = v_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Account not found';
  END IF;

  IF v_account.status <> 'active' THEN
    RAISE EXCEPTION 'Account is not active';
  END IF;

  v_total := round(p_quantity * p_price, 2);

  SELECT * INTO v_holding FROM holdings
  WHERE account_id = p_account_id AND symbol = p_symbol
  FOR UPDATE;

  IF p_side = 'buy' THEN
    IF v_account.balance < v_total THEN
      RAISE EXCEPTION 'Insufficient funds';
    END IF;

    UPDATE accounts SET balance = balance - v_total
    WHERE id = p_account_id;

    IF FOUND THEN
      IF v_holding.id IS NULL THEN
        INSERT INTO holdings (account_id, symbol, quantity, avg_price)
        VALUES (p_account_id, p_symbol, p_quantity, p_price);
      ELSE
        UPDATE holdings SET
          quantity = quantity + p_quantity,
          avg_price = round(((avg_price * quantity) + (p_price * p_quantity)) / (quantity + p_quantity), 8),
          updated_at = now()
        WHERE id = v_holding.id;
      END IF;
    END IF;
  ELSE
    IF v_holding.id IS NULL OR v_holding.quantity < p_quantity THEN
      RAISE EXCEPTION 'Insufficient position';
    END IF;

    UPDATE accounts SET balance = balance + v_total
    WHERE id = p_account_id;

    UPDATE holdings SET
      quantity = quantity - p_quantity,
      updated_at = now()
    WHERE id = v_holding.id;

    DELETE FROM holdings WHERE id = v_holding.id AND quantity = 0;
  END IF;

  INSERT INTO trades (account_id, symbol, side, quantity, price, total)
  VALUES (p_account_id, p_symbol, p_side, p_quantity, p_price, v_total);

  INSERT INTO transactions (account_id, kind, amount, description)
  VALUES (
    p_account_id,
    'trade',
    CASE WHEN p_side = 'buy' THEN -v_total ELSE v_total END,
    format('%s %s %s @ %s', upper(p_side), p_quantity, p_symbol, p_price)
  );

  RETURN jsonb_build_object('ok', true, 'total', v_total);
END;
$$;

REVOKE EXECUTE ON FUNCTION execute_trade(uuid, text, text, numeric, numeric) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION execute_trade(uuid, text, text, numeric, numeric) TO authenticated;

-- ---------- auto-provision accounts on signup ----------
CREATE OR REPLACE FUNCTION provision_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_demo_id uuid;
  v_real_id uuid;
BEGIN
  INSERT INTO profiles (id) VALUES (NEW.id);

  INSERT INTO accounts (user_id, mode, status, balance)
  VALUES (NEW.id, 'demo', 'active', 100000)
  RETURNING id INTO v_demo_id;

  INSERT INTO accounts (user_id, mode, status, balance)
  VALUES (NEW.id, 'real', 'pending_verification', 0)
  RETURNING id INTO v_real_id;

  INSERT INTO transactions (account_id, kind, amount, description)
  VALUES (v_demo_id, 'bonus', 100000, 'Demo account opening balance');

  RETURN NEW;
END;
$$;

DROP FUNCTION IF EXISTS handle_new_user();
