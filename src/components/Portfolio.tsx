import type { Account, Holding, LiveQuote, Market } from '../lib/types';
import { formatKES, formatNum, formatPrice } from '../lib/format';
import { TrendingUp, TrendingDown, Briefcase } from 'lucide-react';

interface Props {
  account: Account | null;
  holdings: Holding[];
  markets: Market[];
  quotes: Record<string, LiveQuote>;
  onTrade: (symbol: string, side: 'buy' | 'sell') => void;
}

export default function Portfolio({ account, holdings, markets, quotes, onTrade }: Props) {
  const rows = holdings
    .map((h) => {
      const market = markets.find((m) => m.symbol === h.symbol);
      const q = quotes[h.symbol];
      const value = h.quantity * (q?.price ?? 0);
      const cost = h.quantity * h.avg_price;
      return { h, market, q, value, cost, pnl: value - cost, pnlPct: cost > 0 ? ((value - cost) / cost) * 100 : 0 };
    })
    .sort((a, b) => b.value - a.value);

  if (!account) {
    return <p className="text-center text-sm text-slate-500 py-16">No account available.</p>;
  }

  if (rows.length === 0) {
    return (
      <div className="text-center py-20">
        <Briefcase className="w-10 h-10 text-slate-600 mx-auto mb-3" />
        <p className="text-sm text-slate-400 font-medium">No open positions</p>
        <p className="text-xs text-slate-500 mt-1">Buy something from the Markets tab to start your portfolio.</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {rows.map(({ h, market, q, value, pnl, pnlPct }) => {
        const up = pnl >= 0;
        return (
          <div key={h.id} className="bg-ink-900 border border-ink-700 rounded-xl p-4">
            <div className="flex items-start justify-between gap-3 mb-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-mono font-bold text-sm">{h.symbol}</span>
                  {market && (
                    <span className="text-[10px] uppercase tracking-wide font-semibold text-slate-500 bg-ink-800 px-1.5 py-0.5 rounded">
                      {market.asset_type}
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-400 mt-0.5 truncate">
                  {formatNum(h.quantity, 4)} @ avg {formatPrice(h.avg_price, market?.quote_currency ?? 'KES')}
                </p>
              </div>
              <div className="text-right shrink-0">
                <p className="font-mono font-bold">{formatKES(value)}</p>
                <p className={`flex items-center justify-end gap-1 text-xs font-semibold ${up ? 'text-mint-400' : 'text-coral-400'}`}>
                  {up ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                  {up ? '+' : ''}
                  {formatKES(pnl)} ({up ? '+' : ''}
                  {formatNum(pnlPct)}%)
                </p>
              </div>
            </div>
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs text-slate-500 font-mono">
                Now: {q ? formatPrice(q.price, market?.quote_currency ?? 'KES') : '—'}
              </p>
              <div className="flex gap-2">
                <button
                  onClick={() => onTrade(h.symbol, 'buy')}
                  className="px-4 py-1.5 bg-mint-500/15 hover:bg-mint-500 hover:text-ink-950 text-mint-400 font-bold text-xs rounded-lg transition-colors"
                >
                  BUY MORE
                </button>
                <button
                  onClick={() => onTrade(h.symbol, 'sell')}
                  className="px-4 py-1.5 bg-coral-500/15 hover:bg-coral-500 hover:text-ink-950 text-coral-400 font-bold text-xs rounded-lg transition-colors"
                >
                  SELL
                </button>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
