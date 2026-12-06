/*
# Repair profile provisioning and add the signup trigger

1. Plain-English explanation
Ensures every existing and future account has a profile row. Earlier
accounts could be missing profiles because the provisioning function existed
without the database trigger that calls it. This migration backfills missing
profiles and account wallets for existing users, then installs the trigger
for future signups.

2. Modified Tables
- `profiles`: backfills missing rows using signup name and phone metadata.
- `accounts`: backfills missing demo and real accounts for existing users.
- `transactions`: adds the demo opening-balance record for newly backfilled
  demo accounts.

3. Security
- No RLS policy is loosened.
- The existing `provision_new_user()` function remains SECURITY DEFINER with
  a fixed search path.
- The trigger only runs after a new auth user is created.
*/

INSERT INTO profiles (id, full_name, phone)
SELECT
  u.id,
  COALESCE(u.raw_user_meta_data->>'full_name', ''),
  COALESCE(u.raw_user_meta_data->>'phone', '')
FROM auth.users u
WHERE NOT EXISTS (
  SELECT 1 FROM profiles p WHERE p.id = u.id
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO accounts (user_id, mode, status, balance)
SELECT u.id, 'demo', 'active', 100000
FROM auth.users u
WHERE NOT EXISTS (
  SELECT 1 FROM accounts a WHERE a.user_id = u.id AND a.mode = 'demo'
)
ON CONFLICT (user_id, mode) DO NOTHING;

INSERT INTO accounts (user_id, mode, status, balance)
SELECT u.id, 'real', 'pending_verification', 0
FROM auth.users u
WHERE NOT EXISTS (
  SELECT 1 FROM accounts a WHERE a.user_id = u.id AND a.mode = 'real'
)
ON CONFLICT (user_id, mode) DO NOTHING;

INSERT INTO transactions (account_id, user_id, kind, amount, description)
SELECT a.id, a.user_id, 'bonus', 100000, 'Demo account opening balance'
FROM accounts a
WHERE a.mode = 'demo'
  AND a.balance = 100000
  AND NOT EXISTS (
    SELECT 1 FROM transactions t
    WHERE t.account_id = a.id
      AND t.kind = 'bonus'
      AND t.description = 'Demo account opening balance'
  );

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW
EXECUTE FUNCTION provision_new_user();
