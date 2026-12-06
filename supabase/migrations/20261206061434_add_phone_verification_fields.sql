/*
# Add phone + WhatsApp verification fields to profiles

1. Plain-English explanation
Signup now requires a phone number alongside email. Email is verified
automatically by the auth system. Phone numbers will be verified through
WhatsApp: when the user taps "Verify via WhatsApp", the app generates a
6-digit code, stores it on the profile, and opens WhatsApp with the code
pre-filled. A future WhatsApp webhook will confirm the code inbound and
set phone_verified to true.

2. Modified Tables
- `profiles`: adds `phone_verified` (boolean, default false) and
  `phone_verification_code` (text, nullable — the pending WhatsApp code).

3. Security
- No new policies; profiles remains owner-scoped. Existing table-level
  UPDATE grant for authenticated already covers the new columns.
*/

ALTER TABLE profiles ADD COLUMN IF NOT EXISTS phone_verified boolean NOT NULL DEFAULT false;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS phone_verification_code text;
