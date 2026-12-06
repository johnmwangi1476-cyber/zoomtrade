import { useEffect, useState } from 'react';
import { Loader2, X, Check, ArrowRightLeft } from 'lucide-react';
import type { DemoPayoutResult, Holding, LiveQuote, Market, TradeSide } from '../lib/types';
import { useApp } from '../context/AppContext';
import { formatKES, formatNum } from '../lib/format';
import { playTradeOutcomeSound } from '../lib/sounds';

interface Props {
  symbol: string;
  initialSide: TradeSide;
  markets: Market[];
  quotes: Record<string, LiveQuote>;
  balance: number;
  holdings: Holding[];
  onClose: () => void;
  onDone: () => void;
}

export default function TradeModal({ symbol, initialSide, markets, quotes, balance, holdings, onClose, onDone }: Props) {
  const { executeTrade, executeDemoPayout, executeRealPayout, activeMode, activeAccount } = useApp();
  const market = markets.find((m) => m.symbol === symbol);
  const quote = quotes[symbol];
  const holding = holdings.find((h) => h.symbol === symbol);

  const [side, setSide] = useState<TradeSide>(initialSide);
  const [tradeType, setTradeType] = useState<'market' | 'payout'>('payout');
  const [qtyText, setQtyText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [payoutResult, setPayoutResult] = useState<DemoPayoutResult | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const qty = parseFloat(qtyText) || 0;
  const price = quote?.price ?? market?.base_price ?? 0;
  const total = qty * price;
  const maxBuy = price > 0 ? balance / price : 0;
  const maxSell = holding?.quantity ?? 0;
  const max = side === 'buy' ? maxBuy : maxSell;
  const isPayout = tradeType === 'payout';
  const isReal = activeMode === 'real';
  const potentialProfit = qty * 0.9;
  const potentialReturn = qty + potentialProfit;
  const canSubmit = isPayout
    ? qty >= 1 && qty <= balance
    : qty > 0 && total > 0 && (side === 'buy' ? total <= balance : qty <= maxSell);

  async function submit() {
    if (!canSubmit) return;
    setBusy(true);
    setError(null);
    if (isPayout) {
      const result = isReal
        ? await executeRealPayout(symbol, side, qty)
        : await executeDemoPayout(symbol, side, qty);
      setBusy(false);
      if (typeof result === 'string') {
        setError(result);
        return;
      }
      playTradeOutcomeSound(result.outcome);
      setPayoutResult(result);
      setSuccess(true);
      onDone();
      setTimeout(onClose, 1800);
      return;
    }

    const err = await executeTrade(symbol, side, qty, price);
    setBusy(false);
    if (err) {
      setError(err);
      return;
    }
    setSuccess(true);
    onDone();
    setTimeout(onClose, 1400);
  }

  if (!market || !quote) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full sm:max-w-md bg-ink-900 border border-ink-700 rounded-t-2xl sm:rounded-2xl p-6 shadow-2xl">
        <div className="flex items-start justify-between mb-5">
          <div>
            <div className="flex items-center gap-2">
              <h3 className="font-bold text-lg">{market.symbol}</h3>
              <span className="text-[10px] uppercase tracking-wide font-semibold text-slate-500 bg-ink-800 px-1.5 py-0.5 rounded">
                {activeMode}
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">{market.name}</p>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-ink-800">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2 p-1 bg-ink-850 rounded-lg mb-5">
          {(['payout', 'market'] as const).map((type) => (
            <button
              key={type}
              onClick={() => { setTradeType(type); setQtyText(''); setError(null); }}
              className={`py-2 text-xs font-bold rounded-md transition-colors ${
                tradeType === type ? 'bg-ink-700 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              {type === 'payout' ? 'Fixed payout' : 'Market order'}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-2 p-1 bg-ink-850 rounded-lg mb-5">
          {(['buy', 'sell'] as const).map((s) => (
            <button
              key={s}
              onClick={() => setSide(s)}
              className={`py-2 text-sm font-bold rounded-md transition-colors ${
                side === s
                  ? s === 'buy'
                    ? 'bg-mint-500 text-ink-950'
                    : 'bg-coral-500 text-ink-950'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {s === 'buy' ? 'BUY' : 'SELL'}
            </button>
          ))}
        </div>

        {success ? (
          <div className="text-center py-8">
            <div className={`w-12 h-12 rounded-full flex items-center justify-center mx-auto mb-3 ${payoutResult?.outcome === 'loss' ? 'bg-coral-500/20' : 'bg-mint-500/20'}`}>
              <Check className={`w-6 h-6 ${payoutResult?.outcome === 'loss' ? 'text-coral-400' : 'text-mint-400'}`} />
            </div>
            {payoutResult ? (
              <>
                <p className={`font-semibold ${payoutResult.outcome === 'win' ? 'text-mint-400' : 'text-coral-400'}`}>
                  {isReal ? 'Real trade' : 'Demo trade'} {payoutResult.outcome === 'win' ? 'won' : 'lost'}
                </p>
                <p className="text-xs text-slate-400 mt-2 font-mono">
                  Stake {formatKES(payoutResult.stake)} · {payoutResult.outcome === 'win' ? `Profit +${formatKES(payoutResult.profit)}` : `Loss -${formatKES(payoutResult.stake)}`}
                </p>
                {payoutResult.outcome === 'win' && <p className="text-xs text-slate-500 mt-1">Total return: {formatKES(payoutResult.total_return)}</p>}
              </>
            ) : (
              <>
                <p className="font-semibold">Order executed</p>
                <p className="text-xs text-slate-400 mt-1 font-mono">
                  {side === 'buy' ? 'Bought' : 'Sold'} {formatNum(qty, 4)} {symbol}
                </p>
              </>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            <div>
              <div className="flex justify-between items-baseline mb-1.5">
                <label className="text-xs font-medium text-slate-400">{isPayout ? 'Stake (KES)' : `Quantity (${symbol})`}</label>
                <button
                  onClick={() => setQtyText(isPayout ? String(Math.floor(balance * 100) / 100) : String(Math.floor(max * 10000) / 10000))}
                  className="text-[11px] font-semibold text-mint-400 hover:text-mint-500"
                >
                  Max: {isPayout ? formatKES(balance) : formatNum(max, 4)}
                </button>
              </div>
              <input
                type="number"
                min="0"
                step="any"
                value={qtyText}
                onChange={(e) => setQtyText(e.target.value)}
                placeholder="0.00"
                className="w-full bg-ink-850 border border-ink-700 rounded-lg px-3.5 py-2.5 font-mono text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-mint-500/50 focus:border-mint-500"
              />
            </div>

            {isPayout ? (
              <div className="bg-ink-850 border border-ink-700 rounded-lg px-4 py-3 space-y-1.5 text-sm">
                <div className="flex justify-between text-slate-400">
                  <span>{isReal ? 'Win chance' : 'Simulated win chance'}</span>
                  <span className="font-mono text-mint-400">80%</span>
                </div>
                <div className="flex justify-between text-slate-400">
                  <span>If this wins</span>
                  <span className="font-mono text-white">+{formatKES(potentialProfit)}</span>
                </div>
                <div className="flex justify-between text-slate-400">
                  <span>Total return</span>
                  <span className="font-mono text-white font-bold">{formatKES(potentialReturn)}</span>
                </div>
              </div>
            ) : (
              <div className="bg-ink-850 border border-ink-700 rounded-lg px-4 py-3 space-y-1.5 text-sm">
                <div className="flex justify-between text-slate-400">
                  <span>Live price</span>
                  <span className="font-mono text-white">{formatNum(price, price < 10 ? 4 : 2)}</span>
                </div>
                <div className="flex justify-between text-slate-400">
                  <span>Est. total</span>
                  <span className="font-mono text-white font-bold">{formatKES(total)}</span>
                </div>
                <div className="flex justify-between text-slate-400">
                  <span>Cash after</span>
                  <span className="font-mono text-white">
                    {formatKES(side === 'buy' ? Math.max(balance - total, 0) : balance + total)}
                  </span>
                </div>
              </div>
            )}

            {error && (
              <p className="text-sm text-coral-400 bg-coral-500/10 border border-coral-500/30 rounded-lg px-3 py-2">{error}</p>
            )}

            <button
              onClick={submit}
              disabled={!canSubmit || busy}
              className={`w-full flex items-center justify-center gap-2 font-bold py-3 rounded-lg text-sm transition-colors disabled:opacity-50 ${
                side === 'buy' ? 'bg-mint-500 hover:bg-mint-400 text-ink-950' : 'bg-coral-500 hover:bg-coral-400 text-ink-950'
              }`}
            >
              {busy ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <>
                  <ArrowRightLeft className="w-4 h-4" />
                  {isPayout ? (isReal ? 'Place real trade' : 'Place demo trade') : `${side === 'buy' ? 'Buy' : 'Sell'} ${symbol}`}
                </>
              )}
            </button>

            <p className="text-center text-[11px] text-slate-500">
              {isPayout
                ? isReal
                  ? 'Real fixed-payout trade · 80% win chance · 90% profit on a win · settled from your real wallet'
                  : 'Demo simulation only · 80% simulated win chance · 90% profit on a win'
                : activeAccount?.mode === 'demo' ? 'Demo practice order — virtual funds only' : 'Real account orders require verification'}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
