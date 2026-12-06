/*
# Add real-account payment request groundwork

1. Plain-English explanation
- Adds a private queue for real-account deposit and withdrawal requests.
- The profile panel can now prepare payment requests without pretending that
  money has arrived or been withdrawn.
- Requests default to the planned M-Pesa provider and remain `pending` until a
  future payment integration confirms them.

2. New table: `cash_requests`
- `id`: unique request identifier.
- `account_id`: the user's real account.
- `user_id`: authenticated owner, filled from auth.uid().
- `kind`: deposit or withdrawal.
- `amount`: positive KES amount.
- `currency`: KES by default.
- `provider`: M-Pesa by default for the first payment integration.
- `status`: pending, processing, completed, failed, or cancelled.
- `provider_reference`: optional provider transaction reference for callbacks.
- `created_at`, `updated_at`: request timestamps.

3. Security
- RLS is enabled and users can read only their own requests.
- Client-side insert, update, and delete policies deny direct changes. The
  browser must use the protected `create_real_cash_request` action.
- The function derives the caller from auth.uid(), verifies the real account
  belongs to that caller, rejects suspended accounts, validates amount limits,
  and prevents more than one pending withdrawal at a time.
- No real account balance is changed by this request action.

4. Grants
- Authenticated users receive SELECT on their own request rows.
- The request function is executable only by authenticated users.
- Anonymous callers receive neither table access nor function access.

5. Important notes
- This prepares the app for M-Pesa; it does not send an STK Push yet.
- A future server-side payment callback must mark requests completed and then
  update balances atomically.
- The migration is idempotent and safe to apply again.
*/

CREATE TABLE IF NOT EXISTS cash_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id uuid NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('deposit', 'withdrawal')),
  amount numeric(20, 2) NOT NULL CHECK (amount > 0 AND amount <= 1000000),
  currency text NOT NULL DEFAULT 'KES',
  provider text NOT NULL DEFAULT 'mpesa',
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'processing', 'completed', 'failed', 'cancelled')),
  provider_reference text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE cash_requests ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON cash_requests TO authenticated;

DROP POLICY IF EXISTS "Users can view own cash requests" ON cash_requests;
CREATE POLICY "Users can view own cash requests"
ON cash_requests FOR SELECT
TO authenticated
USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Cash requests cannot be inserted directly" ON cash_requests;
CREATE POLICY "Cash requests cannot be inserted directly"
ON cash_requests FOR INSERT
TO authenticated
WITH CHECK (false);

DROP POLICY IF EXISTS "Cash requests cannot be updated directly" ON cash_requests;
CREATE POLICY "Cash requests cannot be updated directly"
ON cash_requests FOR UPDATE
TO authenticated
USING (false)
WITH CHECK (false);

DROP POLICY IF EXISTS "Cash requests cannot be deleted directly" ON cash_requests;
CREATE POLICY "Cash requests cannot be deleted directly"
ON cash_requests FOR DELETE
TO authenticated
USING (false);

CREATE INDEX IF NOT EXISTS cash_requests_user_created_idx
ON cash_requests (user_id, created_at DESC);

CREATE OR REPLACE FUNCTION create_real_cash_request(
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
  v_request_id uuid;
  v_amount numeric(20, 2);
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  IF p_kind NOT IN ('deposit', 'withdrawal') THEN
    RAISE EXCEPTION 'Invalid cash request';
  END IF;

  IF p_amount IS NULL OR p_amount <= 0 OR p_amount > 1000000 THEN
    RAISE EXCEPTION 'Invalid amount';
  END IF;

  v_amount := round(p_amount, 2);

  SELECT * INTO v_account
  FROM accounts
  WHERE id = p_account_id
    AND user_id = v_user_id
    AND mode = 'real'
  FOR UPDATE;

  IF NOT FOUND OR v_account.status = 'suspended' THEN
    RAISE EXCEPTION 'Real account is not available';
  END IF;

  IF p_kind = 'withdrawal' THEN
    IF v_account.balance < v_amount THEN
      RAISE EXCEPTION 'Insufficient real balance';
    END IF;

    IF EXISTS (
      SELECT 1
      FROM cash_requests
      WHERE account_id = p_account_id
        AND user_id = v_user_id
        AND kind = 'withdrawal'
        AND status IN ('pending', 'processing')
    ) THEN
      RAISE EXCEPTION 'A withdrawal is already pending';
    END IF;
  END IF;

  INSERT INTO cash_requests (account_id, user_id, kind, amount)
  VALUES (p_account_id, v_user_id, p_kind, v_amount)
  RETURNING id INTO v_request_id;

  RETURN jsonb_build_object('ok', true, 'request_id', v_request_id, 'status', 'pending');
END;
$$;

REVOKE EXECUTE ON FUNCTION create_real_cash_request(uuid, text, numeric) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION create_real_cash_request(uuid, text, numeric) TO authenticated;
