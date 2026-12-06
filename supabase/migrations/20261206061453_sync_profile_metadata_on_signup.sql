/*
# Sync name and phone from signup metadata into profiles

1. Plain-English explanation
The signup trigger that auto-creates a profile previously left full_name
and phone empty. Signup now requires a Kenyan phone number, so the
trigger copies `full_name` and `phone` from the user's signup metadata
(raw_user_meta_data) into the profile row.

2. Modified Tables / Functions
- `provision_new_user()` trigger function: updated to populate
  full_name and phone from NEW.raw_user_meta_data.

3. Security
- No policy changes; function remains SECURITY DEFINER with fixed
  search_path and only runs on auth.users inserts.
*/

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
  INSERT INTO profiles (id, full_name, phone)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'full_name', ''),
    COALESCE(NEW.raw_user_meta_data->>'phone', '')
  );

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
