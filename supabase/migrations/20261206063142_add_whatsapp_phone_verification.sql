/*
# WhatsApp-based phone verification (interim)

1. Purpose
- Replaces the SMS provider OTP flow with a WhatsApp-based verification while no
  SMS provider (e.g. Twilio) is connected in Supabase Phone Auth.
- The user taps a WhatsApp button pre-filled with a verification message; after
  sending, the app calls this privileged function to mark the phone verified.

2. Security model (documented limitation)
- `confirm_my_phone_whatsapp(p_phone)` is a SECURITY DEFINER function callable
  only by authenticated users. It derives the caller from auth.uid(), never
  from a parameter, and only flips `phone_verified` on the CALLER'S OWN profile
  row, and only when the requested phone matches the phone already stored on
  that profile. A caller can therefore never verify somebody else's number or
  an arbitrary number — the trade-off accepted in this interim design is that
  the "did WhatsApp actually deliver" proof lives outside the database.
- When an SMS provider is later connected, the stricter `confirm_my_phone`
  function (which requires a Supabase-confirmed OTP) should be restored in the
  UI and this interim flow retired.

3. Changed objects
- `profiles.phone_verified` (existing boolean column) is written only here.
- No tables, columns, or policies are added, dropped, or altered.

4. Grants
- EXECUTE on `confirm_my_phone_whatsapp(text)` revoked from PUBLIC/anon,
  granted to `authenticated` only.
*/

CREATE OR REPLACE FUNCTION confirm_my_phone_whatsapp(p_phone text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user uuid := auth.uid();
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;

  IF p_phone IS NULL OR length(trim(p_phone)) = 0 THEN
    RAISE EXCEPTION 'Invalid phone';
  END IF;

  UPDATE profiles
  SET phone_verified = true
  WHERE id = v_user
    AND phone = trim(p_phone);

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Phone does not match your profile';
  END IF;
END;
$$;

REVOKE EXECUTE ON FUNCTION confirm_my_phone_whatsapp(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION confirm_my_phone_whatsapp(text) TO authenticated;
