import { useMemo, useState } from 'react';
import { Search, TrendingUp, TrendingDown } from 'lucide-react';
import type { LiveQuote, Market, TradeSide } from '../lib/types';
import { formatNum, formatPrice } from '../lib/format';

interface Props {
  markets: Market[];
  quotes: Record<string, LiveQuote>;
  onTrade: (symbol: string, side: TradeSide) => void;
  onSelect: (symbol: string) => void;
}

const FILTERS = [
  ['all', 'All'],
  ['stock', 'Stocks'],
  ['forex', 'Forex'],
  ['crypto', 'Crypto'],
] as const;

export default function MarketList({ markets, quotes, onTrade, onSelect }: Props) {
  const [filter, setFilter] = useState<(typeof FILTERS)[number][0]>('all');
  const [search, setSearch] = useState('');

  const filtered = useMemo(
    () =>
      markets.filter(
        (m) =>
          (filter === 'all' || m.asset_type === filter) &&
          (m.name.toLowerCase().includes(search.toLowerCase()) || m.symbol.toLowerCase().includes(search.toLowerCase())),
      ),
    [markets, filter, search],
  );

  return (
    <div>
      <div className="flex flex-col sm:flex-row gap-3 mb-4">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search markets…"
            className="w-full bg-ink-900 border border-ink-700 rounded-lg pl-9 pr-3 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-mint-500/50 focus:border-mint-500"
          />
        </div>
        <div className="flex gap-1.5 p-1 bg-ink-900 border border-ink-700 rounded-lg self-start">
          {FILTERS.map(([key, label]) => (
            <button
              key={key}
              onClick={() => setFilter(key)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                filter === key ? 'bg-ink-700 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {filtered.map((m) => {
          const q = quotes[m.symbol];
          if (!q) return null;
          const up = q.change >= 0;
          return (
            <div
              key={m.symbol}
              onClick={() => onSelect(m.symbol)}
              className="bg-ink-900 border border-ink-700 hover:border-ink-600 rounded-xl p-4 transition-colors cursor-pointer"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-sm">{m.symbol}</span>
                    <span className="text-[10px] uppercase tracking-wide font-semibold text-slate-500 bg-ink-800 px-1.5 py-0.5 rounded">
                      {m.asset_type}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 mt-0.5 truncate">{m.name}</p>
                </div>
                <div className="text-right shrink-0">
                  <p className="font-mono font-bold">{formatPrice(q.price, m.quote_currency)}</p>
                  <p className={`flex items-center justify-end gap-1 text-xs font-semibold ${up ? 'text-mint-400' : 'text-coral-400'}`}>
                    {up ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                    {up ? '+' : ''}
                    {formatNum(q.changePct)}%
                  </p>
                </div>
              </div>

              <Sparkline history={q.history} up={up} />

              <div className="flex gap-2 mt-3">
                <button
                  onClick={(e) => { e.stopPropagation(); onTrade(m.symbol, 'buy'); }}
                  className="flex-1 bg-mint-500/15 hover:bg-mint-500 hover:text-ink-950 text-mint-400 font-bold text-xs py-2 rounded-lg transition-colors"
                >
                  BUY
                </button>
                <button
                  onClick={(e) => { e.stopPropagation(); onTrade(m.symbol, 'sell'); }}
                  className="flex-1 bg-coral-500/15 hover:bg-coral-500 hover:text-ink-950 text-coral-400 font-bold text-xs py-2 rounded-lg transition-colors"
                >
                  SELL
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {filtered.length === 0 && (
        <p className="text-center text-sm text-slate-500 py-16">No markets match your search.</p>
      )}
    </div>
  );
}

function Sparkline({ history, up }: { history: number[]; up: boolean }) {
  const min = Math.min(...history);
  const max = Math.max(...history);
  const range = max - min || 1;
  const points = history
    .map((v, i) => `${(i / (history.length - 1)) * 100},${28 - ((v - min) / range) * 24}`)
    .join(' ');
  const stroke = up ? '#34d399' : '#f87171';
  return (
    <svg viewBox="0 0 100 30" preserveAspectRatio="none" className="w-full h-8 mt-3">
      <polyline points={points} fill="none" stroke={stroke} strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
