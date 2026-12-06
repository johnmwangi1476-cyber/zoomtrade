import type { LiveQuote, Market } from './types';

/**
 * Deterministic pseudo-random price simulation.
 * Each market gets a live quote derived from the base price plus a smooth,
 * seeded random walk driven by the current time — identical for all users.
 */
function seededNoise(seed: number, t: number): number {
  const x = Math.sin(seed * 127.1 + t * 0.00007) * 43758.5453;
  const y = Math.sin(seed * 311.7 + t * 0.00013 + 1.7) * 12345.6789;
  const z = Math.sin(seed * 74.7 + t * 0.00031 + 4.2) * 9876.54321;
  return ((x - Math.floor(x)) - 0.5) * 0.6 + ((y - Math.floor(y)) - 0.5) * 0.3 + ((z - Math.floor(z)) - 0.5) * 0.1;
}

const VOLATILITY: Record<string, number> = {
  stock: 0.008,
  forex: 0.003,
  crypto: 0.02,
};

export function quoteFor(market: Market, now: number): number {
  const vol = VOLATILITY[market.asset_type] ?? 0.01;
  const drift = seededNoise(hash(market.symbol), now) * vol * 10;
  return Math.max(market.base_price * (1 + drift), market.base_price * 0.5);
}

function hash(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) {
    h = (h << 5) - h + s.charCodeAt(i);
    h |= 0;
  }
  return Math.abs(h) || 1;
}

export function buildQuotes(markets: Market[], now: number, points = 40): Record<string, LiveQuote> {
  const quotes: Record<string, LiveQuote> = {};
  for (const m of markets) {
    const price = quoteFor(m, now);
    const history: number[] = [];
    for (let i = points - 1; i >= 0; i--) {
      history.push(quoteFor(m, now - i * 60_000));
    }
    const open = history[0];
    const change = price - open;
    quotes[m.symbol] = {
      price,
      change,
      changePct: open !== 0 ? (change / open) * 100 : 0,
      history,
    };
  }
  return quotes;
}

export interface Candle {
  open: number;
  close: number;
  high: number;
  low: number;
  bucketStart: number;
}

const SAMPLES_PER_CANDLE = 6;

function candleAt(market: Market, bucketStart: number, intervalMs: number): Candle {
  const samples: number[] = [];
  for (let i = 0; i < SAMPLES_PER_CANDLE; i++) {
    samples.push(quoteFor(market, bucketStart + (intervalMs * i) / (SAMPLES_PER_CANDLE - 1)));
  }
  return {
    open: samples[0],
    close: samples[samples.length - 1],
    high: Math.max(...samples),
    low: Math.min(...samples),
    bucketStart,
  };
}

export function buildCandles(market: Market, now: number, count = 30, intervalMs = 15_000): Candle[] {
  const currentBucket = Math.floor(now / intervalMs) * intervalMs;
  const candles: Candle[] = [];
  for (let i = count - 1; i >= 0; i--) {
    candles.push(candleAt(market, currentBucket - i * intervalMs, intervalMs));
  }
  return candles;
}
