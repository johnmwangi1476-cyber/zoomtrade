import type { DemoPayoutTrade, RealPayoutTrade, Trade, Transaction } from '../lib/types';
import { formatKES, formatNum, timeAgo } from '../lib/format';

interface PayoutProps {
  title: string;
  emptyLabel: string;
  trades: (DemoPayoutTrade | RealPayoutTrade)[];
}

function PayoutSection({ title, emptyLabel, trades }: PayoutProps) {
  return (
    <section>
      <h3 className="text-sm font-bold text-white mb-3">{title}</h3>
      {trades.length === 0 ? (
        <p className="text-xs text-slate-500 bg-ink-900 border border-ink-700 rounded-xl px-4 py-6 text-center">
          {emptyLabel}
        </p>
      ) : (
        <div className="space-y-2">
          {trades.map((trade) => (
            <div key={trade.id} className="bg-ink-900 border border-ink-700 rounded-xl px-4 py-3 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-semibold">
                  <span className={trade.outcome === 'win' ? 'text-mint-400' : 'text-coral-400'}>
                    {trade.outcome === 'win' ? 'WIN' : 'LOSS'}
                  </span>{' '}
                  <span className="font-mono">{trade.symbol}</span>
                </p>
                <p className="text-[11px] text-slate-500 font-mono">
                  {trade.side.toUpperCase()} · Stake {formatKES(trade.stake)}
                </p>
              </div>
              <div className="text-right shrink-0">
                <p className={`font-mono text-sm font-bold ${trade.outcome === 'win' ? 'text-mint-400' : 'text-coral-400'}`}>
                  {trade.outcome === 'win' ? '+' : '-'}{formatKES(trade.outcome === 'win' ? trade.profit : trade.stake)}
                </p>
                <p className="text-[11px] text-slate-500">{timeAgo(trade.created_at)}</p>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

interface Props {
  trades: Trade[];
  demoPayoutTrades: DemoPayoutTrade[];
  realPayoutTrades: RealPayoutTrade[];
  transactions: Transaction[];
}

export default function HistoryPanel({ trades, demoPayoutTrades, realPayoutTrades, transactions }: Props) {
  if (trades.length === 0 && demoPayoutTrades.length === 0 && realPayoutTrades.length === 0 && transactions.length === 0) {
    return (
      <div className="text-center py-20">
        <p className="text-sm text-slate-400 font-medium">No activity yet</p>
        <p className="text-xs text-slate-500 mt-1">Your trades and cash movements will appear here.</p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <PayoutSection title="Demo payout trades" emptyLabel="No payout trades yet." trades={demoPayoutTrades} />
      <PayoutSection title="Real payout trades" emptyLabel="No payout trades yet." trades={realPayoutTrades} />

      <section>
        <h3 className="text-sm font-bold text-white mb-3">Market trades</h3>
        {trades.length === 0 ? (
          <p className="text-xs text-slate-500 bg-ink-900 border border-ink-700 rounded-xl px-4 py-6 text-center">
            No trades yet.
          </p>
        ) : (
          <div className="space-y-2">
            {trades.map((t) => (
              <div key={t.id} className="bg-ink-900 border border-ink-700 rounded-xl px-4 py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold">
                    <span className={t.side === 'buy' ? 'text-mint-400' : 'text-coral-400'}>
                      {t.side === 'buy' ? 'BUY' : 'SELL'}
                    </span>{' '}
                    <span className="font-mono">{t.symbol}</span>
                  </p>
                  <p className="text-[11px] text-slate-500 font-mono">
                    {formatNum(t.quantity, 4)} @ {formatNum(t.price, t.price < 10 ? 4 : 2)}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p className="font-mono text-sm font-bold">{formatKES(t.total)}</p>
                  <p className="text-[11px] text-slate-500">{timeAgo(t.created_at)}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section>
        <h3 className="text-sm font-bold text-white mb-3">Cash Movements</h3>
        <div className="space-y-2">
          {transactions.map((tx) => (
            <div key={tx.id} className="bg-ink-900 border border-ink-700 rounded-xl px-4 py-3 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-semibold capitalize">{tx.kind}</p>
                <p className="text-[11px] text-slate-500 truncate">{tx.description}</p>
              </div>
              <div className="text-right shrink-0">
                <p className={`font-mono text-sm font-bold ${tx.amount >= 0 ? 'text-mint-400' : 'text-coral-400'}`}>
                  {tx.amount >= 0 ? '+' : ''}
                  {formatKES(tx.amount)}
                </p>
                <p className="text-[11px] text-slate-500">{timeAgo(tx.created_at)}</p>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
