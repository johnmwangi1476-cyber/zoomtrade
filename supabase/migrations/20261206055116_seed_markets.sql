/*
# Seed market instruments

1. Plain-English explanation
Populates the public `markets` table with the initial tradeable instruments:
Kenyan equities (NSE), popular international stocks, major forex pairs
(quoted in their own currencies), and leading cryptocurrencies. Prices are
realistic reference values the app uses as the starting point for its
simulated live price feed.

2. Modified Tables
- `markets`: inserts seed rows only (idempotent — skips existing symbols).

3. Security
- No policy changes; markets remain publicly readable.
*/

INSERT INTO markets (symbol, name, asset_type, exchange, base_price, quote_currency) VALUES
  ('SCOM', 'Safaricom PLC', 'stock', 'NSE', 27.50, 'KES'),
  ('EQTY', 'Equity Group Holdings', 'stock', 'NSE', 48.25, 'KES'),
  ('KCB', 'KCB Group PLC', 'stock', 'NSE', 41.10, 'KES'),
  ('EABL', 'East African Breweries', 'stock', 'NSE', 189.00, 'KES'),
  ('COOP', 'Co-operative Bank', 'stock', 'NSE', 14.85, 'KES'),
  ('AAPL', 'Apple Inc.', 'stock', 'NASDAQ', 229.40, 'USD'),
  ('TSLA', 'Tesla Inc.', 'stock', 'NASDAQ', 386.20, 'USD'),
  ('MSFT', 'Microsoft Corp.', 'stock', 'NASDAQ', 424.80, 'USD'),
  ('NVDA', 'NVIDIA Corp.', 'stock', 'NASDAQ', 138.60, 'USD'),
  ('AMZN', 'Amazon.com Inc.', 'stock', 'NASDAQ', 208.90, 'USD'),
  ('USDKES', 'US Dollar / Kenyan Shilling', 'forex', 'FX', 129.35, 'KES'),
  ('EURKES', 'Euro / Kenyan Shilling', 'forex', 'FX', 140.20, 'KES'),
  ('GBPKES', 'British Pound / Kenyan Shilling', 'forex', 'FX', 164.75, 'KES'),
  ('EURUSD', 'Euro / US Dollar', 'forex', 'FX', 1.0842, 'USD'),
  ('BTCUSD', 'Bitcoin', 'crypto', 'Crypto', 96450.00, 'USD'),
  ('ETHUSD', 'Ethereum', 'crypto', 'Crypto', 3420.00, 'USD'),
  ('USDT', 'Tether', 'crypto', 'Crypto', 1.00, 'USD')
ON CONFLICT (symbol) DO NOTHING;
