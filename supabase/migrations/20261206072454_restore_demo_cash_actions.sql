/*
# Restore secure demo deposit and withdrawal actions

1. Plain-English explanation
- Restores the server-side action needed by the Deposit and Withdraw buttons in
  the profile panel.
- These controls change virtual demo funds only; they do not connect to a bank,
  M-Pesa, or any real payment provider.
- Every balance change is checked atomically and recorded in transaction history.

2. Validation and ownership
- The caller is derived from auth.uid().
- The account must belong to the caller, be an active demo account, and be the
  account selected by the application.
- Amounts must be positive and no greater than KES 1,000,000 per action.
- Withdrawals cannot exceed the available demo balance.
- The account row is locked while the balance and transaction are changed.

3. Security and grants
- `adjust_demo_cash` is SECURITY DEFINER with a fixed public search path.
- EXECUTE is revoked from PUBLIC and anon, and granted to authenticated only.
- Direct browser updates to account balances remain revoked; this function is
  the only deposit or withdrawal path for demo funds.

4. Important notes
- This is practice-wallet functionality only.
- The migration is idempotent and safe to apply again.
*/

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
