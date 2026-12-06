/*
# Add a safe profile editing function

1. Plain-English explanation
Adds the server-side action used by the new Profile panel to update a
user's own name and phone number. Changing a phone number automatically
clears its WhatsApp verification state so an old verified number cannot
remain trusted after the number is replaced.

2. Modified Tables
- `profiles`: client updates are narrowed to `full_name` and `phone` only.
- Verification fields (`phone_verified`, `phone_verification_code`) can no
  longer be changed directly by the browser.

3. New Function
- `update_my_profile(p_full_name, p_phone)`: updates only the signed-in
  user's profile and resets phone verification when the phone changes.

4. Security
- Revokes table-wide UPDATE from authenticated users.
- Grants UPDATE only on user-editable `full_name` and `phone` columns.
- The SECURITY DEFINER function checks `auth.uid()` internally.
- Function execution is available to authenticated users only.
*/

REVOKE UPDATE ON profiles FROM authenticated;
GRANT UPDATE (full_name, phone) ON profiles TO authenticated;

CREATE OR REPLACE FUNCTION update_my_profile(
  p_full_name text,
  p_phone text
)
RETURNS profiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_profile profiles;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  IF p_full_name IS NULL OR length(trim(p_full_name)) < 2 OR length(trim(p_full_name)) > 100 THEN
    RAISE EXCEPTION 'Invalid name';
  END IF;

  IF p_phone IS NULL OR p_phone !~ '^\+254[17][0-9]{8}$' THEN
    RAISE EXCEPTION 'Invalid phone';
  END IF;

  UPDATE profiles
  SET
    full_name = trim(p_full_name),
    phone = p_phone,
    phone_verified = CASE WHEN phone = p_phone THEN phone_verified ELSE false END,
    phone_verification_code = CASE WHEN phone = p_phone THEN phone_verification_code ELSE NULL END
  WHERE id = auth.uid()
  RETURNING * INTO v_profile;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Profile not found';
  END IF;

  RETURN v_profile;
END;
$$;

REVOKE EXECUTE ON FUNCTION update_my_profile(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION update_my_profile(text, text) TO authenticated;
