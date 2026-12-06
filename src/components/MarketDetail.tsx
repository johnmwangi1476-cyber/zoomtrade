import { ArrowLeft, TrendingUp, TrendingDown } from 'lucide-react';
import type { LiveQuote, Market, TradeSide } from '../lib/types';
import type { Candle } from '../lib/pricing';
import { formatNum, formatPrice } from '../lib/format';
import CandleChart from './CandleChart';

interface Props {
  market: Market;
  quote: LiveQuote;
  candles: Candle[];
  onBack: () => void;
  onTrade: (symbol: string, side: TradeSide) => void;
}

export default function MarketDetail({ market, quote, candles, onBack, onTrade }: Props) {
  const last = candles[candles.length - 1];
  const trendUp = last ? last.close >= last.open : quote.change >= 0;
  const signal: TradeSide = trendUp ? 'buy' : 'sell';
  const prev = candles[candles.length - 2] ?? last;
  const candleRising = last && prev ? last.close > prev.close : trendUp;

  return (
    <div>
      <button
        onClick={onBack}
        className="flex items-center gap-2 text-sm text-slate-400 hover:text-white mb-4 transition-colors"
      >
        <ArrowLeft className="w-4 h-4" />
        All markets
      </button>

      <div className="flex flex-wrap items-start justify-between gap-4 mb-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h2 className="text-2xl font-extrabold font-mono">{market.symbol}</h2>
            <span className="text-[10px] uppercase tracking-wide font-semibold text-slate-500 bg-ink-800 px-2 py-1 rounded">
              {market.asset_type} · {market.exchange}
            </span>
          </div>
          <p className="text-sm text-slate-400 mt-1">{market.name}</p>
        </div>
        <div className="text-right">
          <p className="font-mono text-2xl font-bold">{formatPrice(quote.price, market.quote_currency)}</p>
          <p className={`text-sm font-semibold ${quote.change >= 0 ? 'text-mint-400' : 'text-coral-400'}`}>
            {quote.change >= 0 ? '+' : ''}
            {formatNum(quote.changePct)}% today
          </p>
        </div>
      </div>

      <div
        className={`rounded-xl border p-5 mb-5 transition-colors ${
          trendUp ? 'bg-mint-500/10 border-mint-500/40' : 'bg-coral-500/10 border-coral-500/40'
        }`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center gap-4 sm:gap-6">
          <div
            className={`w-14 h-14 rounded-full flex items-center justify-center shrink-0 ${
              trendUp ? 'bg-mint-500/20' : 'bg-coral-500/20'
            }`}
          >
            {trendUp ? (
              <TrendingUp className="w-7 h-7 text-mint-400" strokeWidth={2.5} />
            ) : (
              <TrendingDown className="w-7 h-7 text-coral-400" strokeWidth={2.5} />
            )}
          </div>
          <div className="flex-1 min-w-0">
            <p className={`text-lg font-extrabold ${trendUp ? 'text-mint-400' : 'text-coral-400'}`}>
              {trendUp ? 'Candle going UP — signal: BUY' : 'Candle going DOWN — signal: SELL'}
            </p>
            <p className="text-sm text-slate-300 mt-0.5">
              The latest candle is {candleRising ? 'rising' : 'falling'}
              {last && <> — open {formatNum(last.open, 2)} → close {formatNum(last.close, 2)}</>}. A{' '}
              <span className={trendUp ? 'text-mint-400 font-semibold' : 'text-coral-400 font-semibold'}>
                {signal.toUpperCase()}
              </span>{' '}
              signal is active while the trend holds. Signals are informational only, not financial advice.
            </p>
          </div>
          <button
            onClick={() => onTrade(market.symbol, signal)}
            className={`shrink-0 font-extrabold text-sm px-8 py-3 rounded-xl transition-colors ${
              trendUp
                ? 'bg-mint-500 hover:bg-mint-400 text-ink-950'
                : 'bg-coral-500 hover:bg-coral-400 text-ink-950'
            }`}
          >
            {signal.toUpperCase()} NOW
          </button>
        </div>
      </div>

      <div className="bg-ink-900 border border-ink-700 rounded-xl p-4">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-bold">Candlestick Chart</h3>
          <p className="text-[11px] text-slate-500">15-second candles · live</p>
        </div>
        <CandleChart candles={candles} />
        <div className="flex items-center gap-5 mt-3 text-[11px] text-slate-500">
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-mint-400 inline-block" /> Candle up (close above open) — BUY signal
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-coral-400 inline-block" /> Candle down (close below open) — SELL signal
          </span>
        </div>
      </div>
    </div>
  );
}
