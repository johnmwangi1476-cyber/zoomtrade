# Project memory

## Product intent & audience

- **ZoomTrade KE** — financial trading platform for the Kenyan market (forex, Kenyan/international stocks, crypto; portfolio tracking).
- Dual-mode: demo mode (virtual KES 100,000 wallet, simulated prices) and real mode. **Real mode is now site-owned ("everything comes from my site") — no broker connection.** All balances held in the user's own real wallet, settled server-side.
- 17 markets at launch: Kenyan stocks (Safaricom, Equity, KCB…), international stocks (Apple, Tesla…), forex pairs, crypto.
- **Market Scanner**: scans all markets every 5s, BUY/SELL/WAIT signals with strength, momentum, top five opportunities. Advisory-only by itself.
- **Auto-trader bot**: toggle inside scanner widget. Configurable stake per run, run count (1–100), 90% default signal-strength filter; one fixed-payout trade per 15s, progress counter, auto-stops. **Now runs in real mode too**, same as demo.
- **Fixed-payout stake trading (demo + real)**: user picks stake + BUY/SELL; server-side outcome, 80% win chance; win pays 1.8x stake, loss deducts stake; recorded in History.
- **Real wallet mechanics (new)**: deposits credit the real wallet instantly and unlock trading once it holds funds; withdrawals paid straight from balance. Old M-Pesa "pending payment request" flow replaced with instant site settlement. Real trades settled from the user's real balance via a mirrored real-wallet payout ledger + server settlement function (owner-checked, browser cannot fake outcomes).
- Real wallet starts locked/zero; activates after first deposit.

## Brand personality & voice

- Trustworthy, professional fintech tone; real mode clearly labeled, never pretends to be live.
- Bot/payout mechanics labeled clearly; 90% figure framed as signal filter, not a promised win rate.
- "Broker pending / no live orders" wording removed per user preference; replaced with **"Real wallet settlement · no broker"** copy.
- Assistant flagged transparently that real trades still use simulated prices (no live feed) and that holding client money will eventually require CBA/CMA licensing — a business decision before going live.

## Visual design & UX direction

- Full-screen desktop layout (no max-width cap); responsive on mobile.
- **Market Scanner floating widget bottom-right** (PC + mobile): compact live button, expands to top-opportunities panel; bot controls inside.
- Header DEMO/REAL toggle; demo default.
- **Account menu (hamburger) opens as full-height left sidebar card** (user preference), workspace dimmed; closes via button or outside click. Contains: Profile, Deposit, Withdraw, Transaction history, Support centre.
- Profile: Demo wallet (balance + amount modals logged in History), Real wallet section — deposits settle instantly and activate the account (pending-payments list removed).
- Market cards with sparklines, live prices, change indicators; detail view candlestick chart (up `#34d399`, down `#f87171` on dark), green BUY NOW / red SELL NOW banner.
- Trade window: quantity, live price, estimated total, remaining cash; fixed-payout stake option **now available in real mode too**.
- Tabs: markets, Portfolio (P/L), History — History now has a **real-payout section** alongside demo payout trades (green WIN / red LOSS amounts).
- Signup: email + required Kenyan phone (0712…/2547…/+2547… normalization), email auto-verified.
- **Audio feedback (Web Audio)**: ascending cues for wins/bot-start, descending for losses/bot-stop — active in both demo and real modes.

## Decisions, constraints & rationale

- Stack: Vite + React, Node.js (JavaScript), Supabase (auth + DB), simulated price engine.
- **Payout engines (demo + real) server-authoritative**: real-wallet payout ledger + settlement function mirrored from demo; ownership/balance/active-account checks inside the function; result function not publicly callable.
- Real deposits/withdrawals settle instantly server-side (user's explicit direction: no broker, site is the counterparty); new cash-request id returned directly from creation call to avoid stale-list bugs.
- Bot extension wired to server payout action; earlier wiring bugs (callback hook misuse, toggle markup, redundant bot-completion effect, stray bracket) fixed; single-sourced bot-interval logic.
- M-Pesa pending-queue flow retired in code; Daraja credentials no longer the blocker for wallet movement, but real money rails still to be defined.
- Real market prices still simulated — no live data feed yet.
- WhatsApp verification flow built then removed at user request — flags retained; SMS OTP unconfigured.
- All trade/bot sounds are client-side only, triggered on successful responses (not on errors).

## Open questions & assumptions

- User said "i will explain later" — expect further direction on the site-owned wallet/business model.
- Holding real client funds will require CBA/CMA licensing before going live — unresolved business decision.
- Real trades settle against simulated prices; live market data feed unspecified.
- Payout tuning: user-tunable win rate/payout? Live prices/exit timing vs instant resolution?
- Bot: 90% threshold default and 1–100 runs final? Finish notifications?
- Scanner signal-strength tuning; delivery beyond widget.
- Support centre depth — tickets/chat later?
- Phone verification path (WhatsApp / Meta Cloud API / Twilio SMS via Supabase) unresolved.
- Sound preferences: mute toggle or volume control not yet discussed.
- Final wording/placement of "not financial advice" disclaimer when real mode ships.