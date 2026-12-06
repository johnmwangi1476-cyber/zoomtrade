import { useState, type FormEvent } from 'react';
import { TrendingUp, Loader2 } from 'lucide-react';
import { supabase } from '../lib/supabase';

function normalizePhone(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.startsWith('0')) return `+254${digits.slice(1)}`;
  if (digits.startsWith('254')) return `+${digits}`;
  if (digits.startsWith('7') || digits.startsWith('1')) return `+254${digits}`;
  return raw.trim();
}

function isValidPhone(phone: string): boolean {
  return /^\+254[17]\d{8}$/.test(phone);
}

export default function AuthScreen() {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      if (mode === 'signup') {
        const normalized = normalizePhone(phone);
        if (!isValidPhone(normalized)) {
          setError('Enter a valid Kenyan phone number, e.g. 0712 345 678');
          setBusy(false);
          return;
        }
        const { error: signUpError } = await supabase.auth.signUp({
          email,
          password,
          options: { data: { full_name: fullName, phone: normalized } },
        });
        if (signUpError) throw signUpError;
        setNotice('Account created! You can now sign in.');
        setMode('signin');
      } else {
        const { error: signInError } = await supabase.auth.signInWithPassword({ email, password });
        if (signInError) throw signInError;
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen bg-ink-950 flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="flex items-center gap-3 justify-center mb-8">
          <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-mint-500 to-mint-600 flex items-center justify-center">
            <TrendingUp className="w-6 h-6 text-ink-950" strokeWidth={2.5} />
          </div>
          <div>
            <h1 className="text-2xl font-extrabold text-white tracking-tight">ZoomTrade KE</h1>
            <p className="text-xs text-slate-400">Stocks · Forex · Crypto</p>
          </div>
        </div>

        <div className="bg-ink-900 border border-ink-700 rounded-2xl p-6 sm:p-8 shadow-2xl">
          <div className="grid grid-cols-2 gap-2 p-1 bg-ink-850 rounded-lg mb-6">
            {(['signin', 'signup'] as const).map((m) => (
              <button
                key={m}
                onClick={() => { setMode(m); setError(null); setNotice(null); }}
                className={`py-2 text-sm font-semibold rounded-md transition-colors ${
                  mode === m ? 'bg-mint-500 text-ink-950' : 'text-slate-400 hover:text-white'
                }`}
              >
                {m === 'signin' ? 'Sign In' : 'Create Account'}
              </button>
            ))}
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'signup' && (
              <>
                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1.5">Full name</label>
                  <input
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    required
                    placeholder="Jane Wanjiku"
                    className="w-full bg-ink-850 border border-ink-700 rounded-lg px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-mint-500/50 focus:border-mint-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1.5">Phone number</label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    required
                    placeholder="0712 345 678"
                    className="w-full bg-ink-850 border border-ink-700 rounded-lg px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-mint-500/50 focus:border-mint-500"
                  />
                  <p className="mt-1.5 text-[11px] text-slate-500">
                    Used for your account contact details. Email is verified at signup.
                  </p>
                </div>
              </>
            )}
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">Email</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                placeholder="you@example.com"
                className="w-full bg-ink-850 border border-ink-700 rounded-lg px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-mint-500/50 focus:border-mint-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">Password</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={6}
                placeholder="At least 6 characters"
                className="w-full bg-ink-850 border border-ink-700 rounded-lg px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-mint-500/50 focus:border-mint-500"
              />
            </div>

            {error && (
              <p className="text-sm text-coral-400 bg-coral-500/10 border border-coral-500/30 rounded-lg px-3 py-2">{error}</p>
            )}
            {notice && (
              <p className="text-sm text-mint-400 bg-mint-500/10 border border-mint-500/30 rounded-lg px-3 py-2">{notice}</p>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full flex items-center justify-center gap-2 bg-mint-500 hover:bg-mint-400 disabled:opacity-60 text-ink-950 font-bold py-2.5 rounded-lg text-sm transition-colors"
            >
              {busy && <Loader2 className="w-4 h-4 animate-spin" />}
              {mode === 'signin' ? 'Sign In' : 'Create Account'}
            </button>
          </form>

          <p className="mt-5 text-center text-[11px] leading-relaxed text-slate-500">
            New accounts start with a <span className="text-mint-400 font-semibold">demo wallet of KES 100,000</span> in
            practice funds. Real accounts require verification before live trading.
          </p>
        </div>
      </div>
    </div>
  );
}
