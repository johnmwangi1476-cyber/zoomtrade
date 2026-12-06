/*
# Add secure demo deposit and withdrawal actions

1. Plain-English explanation
- Adds the server-side action used by the dashboard's Deposit and Withdraw
  buttons for the practice wallet.
- Demo users can add or remove virtual KES from their own active demo account.
- Every balance change is checked, applied atomically, and recorded in the
  existing transaction history.
- Real-money funding is intentionally not added here; real deposits require a
  payment provider and account approval.

2. Changed objects
- `accounts.balance`: direct browser updates are revoked from authenticated
  users so balances cannot be changed by editing a request.
- `transactions`: deposit and withdrawal records are written by the secure
  function below.
- New function `adjust_demo_cash(uuid, text, numeric)` accepts an account,
  `deposit` or `withdrawal`, and a positive KES amount.

3. Validation and ownership
- The caller is derived from `auth.uid()`.
- The account must belong to the caller, be in `demo` mode, and have an active
  status.
- Amounts must be positive and no greater than KES 1,000,000 per action.
- Withdrawals cannot exceed the current demo balance.
- The account row is locked while the balance and transaction are changed so
  concurrent actions cannot overspend the wallet.

4. Security and grants
- `adjust_demo_cash` is SECURITY DEFINER with a fixed public search path.
- EXECUTE is revoked from PUBLIC and anon, and granted to authenticated only.
- Authenticated users no longer have direct UPDATE access to account balances;
  trade execution and this controlled function remain the approved mutation
  paths.

5. Important notes
- This is practice-money functionality only. It does not connect to M-Pesa,
  a bank, or any live payment service.
- The migration is idempotent and safe to apply again.
*/

REVOKE UPDATE ON accounts FROM authenticated;

CREATE OR REPLACE FUNCTION adjust_demo_cash(
  p_account_id uuid,
  p_kind text,
  p_amount numeric
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_account accounts;
  v_new_balance numeric(20, 2);
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  IF p_kind NOT IN ('deposit', 'withdrawal') THEN
    RAISE EXCEPTION 'Invalid cash action';
  END IF;

  IF p_amount IS NULL OR p_amount <= 0 OR p_amount > 1000000 THEN
    RAISE EXCEPTION 'Invalid amount';
  END IF;

  SELECT * INTO v_account
  FROM accounts
  WHERE id = p_account_id
    AND user_id = v_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Account not found';
  END IF;

  IF v_account.mode <> 'demo' OR v_account.status <> 'active' THEN
    RAISE EXCEPTION 'Demo account is not available';
  END IF;

  IF p_kind = 'withdrawal' AND v_account.balance < round(p_amount, 2) THEN
    RAISE EXCEPTION 'Insufficient demo balance';
  END IF;

  v_new_balance := CASE
    WHEN p_kind = 'deposit' THEN v_account.balance + round(p_amount, 2)
    ELSE v_account.balance - round(p_amount, 2)
  END;

  UPDATE accounts
  SET balance = v_new_balance
  WHERE id = p_account_id;

  INSERT INTO transactions (account_id, kind, amount, description)
  VALUES (
    p_account_id,
    p_kind,
    CASE WHEN p_kind = 'deposit' THEN round(p_amount, 2) ELSE -round(p_amount, 2) END,
    CASE WHEN p_kind = 'deposit' THEN 'Demo funds deposited' ELSE 'Demo funds withdrawn' END
  );

  RETURN jsonb_build_object('ok', true, 'balance', v_new_balance);
END;
$$;

REVOKE EXECUTE ON FUNCTION adjust_demo_cash(uuid, text, numeric) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION adjust_demo_cash(uuid, text, numeric) TO authenticated;
