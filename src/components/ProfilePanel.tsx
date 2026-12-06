import { useState } from 'react';
import { CheckCircle2, Clock, Loader2, LogOut, Minus, Plus, Save, ShieldCheck, UserRound, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import CashModal from './CashModal';
import { formatKES } from '../lib/format';
import { supabase } from '../lib/supabase';
import type { Profile } from '../lib/types';

interface Props {
  profile: Profile;
  email: string;
  emailVerified: boolean;
  initialCashAction?: 'deposit' | 'withdrawal' | null;
  onClose: () => void;
  onSaved: (profile: Profile) => void;
}

function normalizePhone(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.startsWith('0')) return `+254${digits.slice(1)}`;
  if (digits.startsWith('254')) return `+${digits}`;
  if (digits.startsWith('7') || digits.startsWith('1')) return `+254${digits}`;
  return raw.trim();
}

function isValidKenyanPhone(phone: string): boolean {
  return /^\+254[17]\d{8}$/.test(phone);
}

export default function ProfilePanel({ profile, email, emailVerified, initialCashAction = null, onClose, onSaved }: Props) {
  const [fullName, setFullName] = useState(profile.full_name);
  const [phone, setPhone] = useState(profile.phone);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [cashAction, setCashAction] = useState<'deposit' | 'withdrawal' | null>(initialCashAction);
  const { activeMode, activeAccount, adjustDemoCash, requestRealCash, settleRealCashRequest, cashRequests } = useApp();
  const normalizedPhone = normalizePhone(phone);
  const phoneChanged = normalizedPhone !== profile.phone;

  async function saveProfile() {
    setError(null);
    setNotice(null);
    if (fullName.trim().length < 2) {
      setError('Enter your full name.');
      return;
    }
    if (!isValidKenyanPhone(normalizedPhone)) {
      setError('Enter a valid Kenyan phone number.');
      return;
    }

    setSaving(true);
    const { error: updateError } = await supabase.rpc('update_my_profile', {
      p_full_name: fullName.trim(),
      p_phone: normalizedPhone,
    });
    setSaving(false);

    if (updateError) {
      setError('Your profile could not be saved. Please try again.');
      return;
    }

    onSaved({ ...profile, full_name: fullName.trim(), phone: normalizedPhone, phone_verified: phoneChanged ? false : profile.phone_verified });
    setNotice('Profile saved.');
  }

  const activeRealRequests = cashRequests.filter((r) => r.account_id === activeAccount?.id);
  const pendingRealRequests = activeRealRequests.filter((r) => r.status === 'pending' || r.status === 'processing');

  async function handleRealCash(kind: 'deposit' | 'withdrawal', amount: number): Promise<string | null> {
    const created = await requestRealCash(kind, amount);
    if (created.error) return created.error;
    if (!created.requestId) return 'The payment request could not be completed. Please try again.';
    return settleRealCashRequest(created.requestId);
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <button aria-label="Close profile" onClick={onClose} className="absolute inset-0 bg-black/70 backdrop-blur-sm" />
      <aside className="relative w-full max-w-md h-full overflow-y-auto bg-ink-900 border-l border-ink-700 p-6 shadow-2xl">
        <div className="flex items-start justify-between mb-8">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-full bg-mint-500/15 flex items-center justify-center">
              <UserRound className="w-5 h-5 text-mint-400" />
            </div>
            <div>
              <h2 className="font-bold text-lg">Your profile</h2>
              <p className="text-xs text-slate-400">Account details</p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-ink-800">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1.5">Full name</label>
            <input
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full bg-ink-850 border border-ink-700 rounded-lg px-3.5 py-2.5 text-sm text-white focus:outline-none focus:ring-2 focus:ring-mint-500/50 focus:border-mint-500"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1.5">Email address</label>
            <div className="flex items-center gap-2 bg-ink-850 border border-ink-700 rounded-lg px-3.5 py-2.5">
              <span className="text-sm text-slate-300 truncate flex-1">{email}</span>
              {emailVerified && <CheckCircle2 className="w-4 h-4 text-mint-400 shrink-0" />}
            </div>
            <p className="mt-1.5 text-[11px] text-mint-400 flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5" /> Email verified
            </p>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1.5">Phone number</label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="0712 345 678"
              className="w-full bg-ink-850 border border-ink-700 rounded-lg px-3.5 py-2.5 text-sm text-white focus:outline-none focus:ring-2 focus:ring-mint-500/50 focus:border-mint-500"
            />

          </div>
        </div>

        {error && <p className="mt-5 text-sm text-coral-400 bg-coral-500/10 border border-coral-500/30 rounded-lg px-3 py-2">{error}</p>}
        {notice && <p className="mt-5 text-sm text-mint-400 bg-mint-500/10 border border-mint-500/30 rounded-lg px-3 py-2">{notice}</p>}

        <button
          onClick={saveProfile}
          disabled={saving}
          className="mt-6 w-full flex items-center justify-center gap-2 bg-mint-500 hover:bg-mint-400 disabled:opacity-60 text-ink-950 font-bold py-2.5 rounded-lg text-sm transition-colors"
        >
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
          Save profile
        </button>

        {activeAccount && (activeMode === 'demo' ? (
          <div className="mt-8 pt-6 border-t border-ink-700">
            <div className="flex items-center justify-between mb-3">
              <div>
                <p className="text-sm font-semibold text-white">Demo wallet</p>
                <p className="text-xs text-slate-500 mt-0.5">Manage virtual KES for practice</p>
              </div>
              <span className="font-mono text-sm text-mint-400">{formatKES(activeAccount.balance)}</span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => setCashAction('deposit')}
                className="flex items-center justify-center gap-2 bg-mint-500 hover:bg-mint-400 text-ink-950 font-bold py-2.5 rounded-lg text-sm transition-colors"
              >
                <Plus className="w-4 h-4" />
                Deposit
              </button>
              <button
                onClick={() => setCashAction('withdrawal')}
                className="flex items-center justify-center gap-2 border border-coral-500/40 text-coral-400 hover:bg-coral-500/10 font-bold py-2.5 rounded-lg text-sm transition-colors"
              >
                <Minus className="w-4 h-4" />
                Withdraw
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-8 pt-6 border-t border-ink-700">
            <div className="flex items-center justify-between mb-1">
              <div>
                <p className="text-sm font-semibold text-white">Real wallet</p>
                <p className="text-xs text-slate-500 mt-0.5">Settled by ZoomTrade KE · no broker</p>
              </div>
              <span className="font-mono text-sm text-mint-400">{formatKES(activeAccount.balance)}</span>
            </div>
            <p className="text-[11px] text-slate-500 leading-relaxed mb-3">
              Deposits credit your real wallet instantly and unlock real trading. Withdrawals are paid from your wallet balance.
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => setCashAction('deposit')}
                className="flex items-center justify-center gap-2 bg-mint-500 hover:bg-mint-400 text-ink-950 font-bold py-2.5 rounded-lg text-sm transition-colors"
              >
                <Plus className="w-4 h-4" />
                Deposit
              </button>
              <button
                onClick={() => setCashAction('withdrawal')}
                className="flex items-center justify-center gap-2 border border-coral-500/40 text-coral-400 hover:bg-coral-500/10 font-bold py-2.5 rounded-lg text-sm transition-colors"
              >
                <Minus className="w-4 h-4" />
                Withdraw
              </button>
            </div>
            {pendingRealRequests.length > 0 && (
              <div className="mt-4 space-y-2">
                <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wide">Pending payments</p>
                {pendingRealRequests
                  .map((r) => (
                    <div key={r.id} className="flex items-center justify-between bg-gold-500/10 border border-gold-500/30 rounded-lg px-3 py-2">
                      <span className="flex items-center gap-2 text-xs text-gold-300">
                        <Clock className="w-3.5 h-3.5" />
                        {r.kind === 'deposit' ? 'Deposit' : 'Withdrawal'} · M-Pesa
                      </span>
                      <span className="font-mono text-xs text-gold-300">{formatKES(r.amount)}</span>
                    </div>
                  ))}
              </div>
            )}
          </div>
        ))}

        <div className="mt-8 pt-6 border-t border-ink-700">
          <p className="text-xs text-slate-500 leading-relaxed">
            Keep your contact details up to date so your account information stays accurate.
          </p>
          <button
            onClick={() => supabase.auth.signOut()}
            className="mt-4 w-full flex items-center justify-center gap-2 border border-coral-500/40 text-coral-400 hover:bg-coral-500/10 font-bold py-2.5 rounded-lg text-sm transition-colors"
          >
            <LogOut className="w-4 h-4" />
            Sign out
          </button>
        </div>
      </aside>
      {cashAction && activeAccount && (
        <CashModal
          action={cashAction}
          wallet={activeMode}
          balance={activeAccount.balance}
          onClose={() => setCashAction(null)}
          onSubmit={(amount) => (activeMode === 'demo' ? adjustDemoCash(cashAction, amount) : handleRealCash(cashAction, amount))}
        />
      )}
    </div>
  );
}
