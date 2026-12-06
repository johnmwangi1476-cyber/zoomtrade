import { useEffect, useState } from 'react';
import { Check, Clock, Loader2, Minus, Plus, X } from 'lucide-react';
import { formatKES } from '../lib/format';

type CashAction = 'deposit' | 'withdrawal';
type WalletKind = 'demo' | 'real';

interface Props {
  action: CashAction;
  wallet: WalletKind;
  balance: number;
  onClose: () => void;
  onSubmit: (amount: number) => Promise<string | null>;
}

export default function CashModal({ action, wallet, balance, onClose, onSubmit }: Props) {
  const [amountText, setAmountText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [success, setSuccess] = useState(false);
  const amount = Number(amountText);
  const validAmount = Number.isFinite(amount) && amount > 0 && amount <= 1000000;
  const canSubmit = validAmount && (action === 'deposit' || amount <= balance);
  const isDeposit = action === 'deposit';
  const isDemo = wallet === 'demo';

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  async function submit() {
    if (!canSubmit) return;
    setBusy(true);
    setError(null);
    const submitError = await onSubmit(amount);
    setBusy(false);
    if (submitError) {
      setError(submitError);
      return;
    }
    setSuccess(true);
    setTimeout(onClose, isDemo ? 900 : 1400);
  }

  const walletLabel = isDemo ? 'Demo wallet · virtual KES only' : 'Real wallet · settled by the site';

  return (
    <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full sm:max-w-md bg-ink-900 border border-ink-700 rounded-t-2xl sm:rounded-2xl p-6 shadow-2xl">
        <div className="flex items-start justify-between mb-5">
          <div className="flex items-center gap-3">
            <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${isDeposit ? 'bg-mint-500/15' : 'bg-coral-500/15'}`}>
              {isDeposit ? <Plus className="w-5 h-5 text-mint-400" /> : <Minus className="w-5 h-5 text-coral-400" />}
            </div>
            <div>
              <h3 className="font-bold text-lg">{isDeposit ? 'Deposit funds' : 'Withdraw funds'}</h3>
              <p className="text-xs text-slate-400 mt-0.5">{walletLabel}</p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-ink-800">
            <X className="w-5 h-5" />
          </button>
        </div>

        {success ? (
          <div className="text-center py-8">
            <div className={`w-12 h-12 rounded-full flex items-center justify-center mx-auto mb-3 ${isDemo ? 'bg-mint-500/20' : 'bg-gold-500/20'}`}>
              {isDemo ? <Check className="w-6 h-6 text-mint-400" /> : <Clock className="w-6 h-6 text-gold-400" />}
            </div>
            <p className="font-semibold">{isDemo ? 'Balance updated' : 'Payment settled'}</p>
            <p className="text-xs text-slate-400 mt-1">
              {isDemo
                ? 'Your demo wallet has been updated.'
                : isDeposit
                  ? `${formatKES(amount)} has been credited to your real wallet.`
                  : `${formatKES(amount)} has been withdrawn from your real wallet.`}
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="bg-ink-850 border border-ink-700 rounded-lg px-4 py-3 flex justify-between text-sm">
              <span className="text-slate-400">{isDemo ? 'Available demo cash' : 'Available real cash'}</span>
              <span className="font-mono text-white font-semibold">{formatKES(balance)}</span>
            </div>

            <div>
              <div className="flex justify-between items-baseline mb-1.5">
                <label className="text-xs font-medium text-slate-400">Amount (KES)</label>
                {!isDeposit && (
                  <button onClick={() => setAmountText(String(balance))} className="text-[11px] font-semibold text-mint-400 hover:text-mint-300">
                    Use maximum
                  </button>
                )}
              </div>
              <input
                type="number"
                min="0"
                max="1000000"
                step="0.01"
                value={amountText}
                onChange={(event) => setAmountText(event.target.value)}
                placeholder="0.00"
                autoFocus
                className="w-full bg-ink-850 border border-ink-700 rounded-lg px-3.5 py-3 font-mono text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-mint-500/50 focus:border-mint-500"
              />
            </div>

            <div className="flex gap-2">
              {[1000, 5000, 10000].map((value) => (
                <button
                  key={value}
                  onClick={() => setAmountText(String(value))}
                  className="flex-1 border border-ink-700 hover:border-mint-500/60 hover:text-white text-slate-400 rounded-lg py-2 text-xs font-semibold transition-colors"
                >
                  {formatKES(value)}
                </button>
              ))}
            </div>

            {error && <p className="text-sm text-coral-400 bg-coral-500/10 border border-coral-500/30 rounded-lg px-3 py-2">{error}</p>}
            {!isDeposit && validAmount && amount > balance && (
              <p className="text-sm text-coral-400 bg-coral-500/10 border border-coral-500/30 rounded-lg px-3 py-2">
                The withdrawal cannot exceed your {isDemo ? 'demo' : 'real'} balance.
              </p>
            )}

            <button
              onClick={submit}
              disabled={!canSubmit || busy}
              className={`w-full flex items-center justify-center gap-2 font-bold py-3 rounded-lg text-sm transition-colors disabled:opacity-50 ${
                isDeposit ? 'bg-mint-500 hover:bg-mint-400 text-ink-950' : 'bg-coral-500 hover:bg-coral-400 text-ink-950'
              }`}
            >
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : isDeposit ? <Plus className="w-4 h-4" /> : <Minus className="w-4 h-4" />}
              {isDemo
                ? isDeposit
                  ? 'Deposit to demo wallet'
                  : 'Withdraw from demo wallet'
                : isDeposit
                  ? 'Deposit to real wallet'
                  : 'Withdraw from real wallet'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
