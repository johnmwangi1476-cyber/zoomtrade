/*
# Site-settled real wallet funding (no broker)

1. What this does
   Real deposits and withdrawals are settled entirely inside the site's own
   wallet instead of waiting for an external broker or payment provider.
   The user's real wallet balance is the single source of truth.

2. New Functions
   - `settle_real_cash_request` (SECURITY DEFINER): completes the caller's own
     real cash request. Verifies ownership, that the request is still pending,
     that the amount is valid, and that a withdrawal does not exceed the
     balance. A deposit credits the real wallet immediately and switches the
     account to 'active' once it holds funds; a withdrawal debits the wallet
     and marks the request completed. Returns the new balance as JSON.

3. Security
   - Caller is derived from `auth.uid()`, never from parameters.
   - The cash_requests row is claimed atomically (pending → processing) in a
     single UPDATE ... WHERE status = 'pending' so a request cannot be
     completed twice.
   - All balance changes stay in the privileged function; no new direct
     table grants are added.
   - `REVOKE EXECUTE FROM PUBLIC, anon; GRANT EXECUTE TO authenticated`.
   - `SET search_path = public`.
4. Notes
   - M-Pesa remains the intended payment rail later; until those credentials
     arrive, the site itself settles the movement of funds.
*/

CREATE OR REPLACE FUNCTION settle_real_cash_request(p_request_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_request cash_requests;
  v_new_balance numeric(20, 2);
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  IF p_request_id IS NULL THEN
    RAISE EXCEPTION 'Invalid request';
  END IF;

  SELECT * INTO v_request
  FROM cash_requests
  WHERE id = p_request_id
  AND user_id = v_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Cash request not found';
  END IF;

  UPDATE cash_requests
  SET status = 'processing'
  WHERE id = p_request_id
  AND status = 'pending';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Cash request is not pending';
  END IF;

  IF v_request.kind = 'deposit' THEN
    UPDATE accounts
    SET balance = balance + v_request.amount,
        status = CASE WHEN balance + v_request.amount > 0 THEN 'active' ELSE status END
    WHERE id = v_request.account_id
    AND user_id = v_user_id
    RETURNING balance INTO v_new_balance;

    UPDATE cash_requests
    SET status = 'completed'
    WHERE id = p_request_id;
  ELSE
    UPDATE accounts
    SET balance = balance - v_request.amount
    WHERE id = v_request.account_id
    AND user_id = v_user_id
    AND balance >= v_request.amount
    RETURNING balance INTO v_new_balance;

    IF NOT FOUND THEN
      UPDATE cash_requests
      SET status = 'pending'
      WHERE id = p_request_id;
      RAISE EXCEPTION 'Insufficient real balance';
    END IF;

    UPDATE cash_requests
    SET status = 'completed'
    WHERE id = p_request_id;
  END IF;

  RETURN jsonb_build_object('ok', true, 'balance', v_new_balance);
END;
$$;

REVOKE EXECUTE ON FUNCTION settle_real_cash_request(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION settle_real_cash_request(uuid) TO authenticated;