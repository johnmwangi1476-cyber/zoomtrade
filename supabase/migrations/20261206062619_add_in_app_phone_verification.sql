/*
# Add secure in-app phone verification confirmation

1. Plain-English explanation
Adds the server-side action the profile panel calls after a user enters the
SMS code sent by Supabase Auth. The database checks the signed-in account's
confirmed phone directly against auth.users before setting the profile's
phone_verified flag.

2. New Function
- `confirm_my_phone(p_phone)`: confirms only the current user's phone when
  Supabase Auth has a matching phone and a non-null phone confirmation time.

3. Security
- The function derives the user from `auth.uid()` and never trusts a user ID
  supplied by the browser.
- Verification fields remain protected from direct table updates.
- EXECUTE is revoked from PUBLIC and anon, and granted only to authenticated.
*/

CREATE OR REPLACE FUNCTION confirm_my_phone(p_phone text)
RETURNS profiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_auth_phone text;
  v_phone_confirmed_at timestamptz;
  v_profile profiles;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT phone, phone_confirmed_at
  INTO v_auth_phone, v_phone_confirmed_at
  FROM auth.users
  WHERE id = auth.uid();

  IF v_auth_phone IS NULL OR v_auth_phone <> p_phone OR v_phone_confirmed_at IS NULL THEN
    RAISE EXCEPTION 'Phone is not confirmed';
  END IF;

  UPDATE profiles
  SET phone_verified = true, phone_verification_code = NULL
  WHERE id = auth.uid() AND phone = p_phone
  RETURNING * INTO v_profile;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Profile not found';
  END IF;

  RETURN v_profile;
END;
$$;

REVOKE EXECUTE ON FUNCTION confirm_my_phone(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION confirm_my_phone(text) TO authenticated;
