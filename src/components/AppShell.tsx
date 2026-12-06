import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { ArrowDownUp, CircleDollarSign, History, HelpCircle, LogOut, Menu, Minus, Plus, TrendingUp, UserRound, Wallet, X } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { useApp } from '../context/AppContext';
import { buildQuotes, buildCandles } from '../lib/pricing';
import { formatKES } from '../lib/format';
import type { LiveQuote, Profile, TradeSide } from '../lib/types';
import MarketList from './MarketList';
import MarketScanner from './MarketScanner';
import MarketDetail from './MarketDetail';
import Portfolio from './Portfolio';
import TradeModal from './TradeModal';
import HistoryPanel from './HistoryPanel';
import ProfilePanel from './ProfilePanel';
import SupportPanel from './SupportPanel';

type Tab = 'markets' | 'portfolio' | 'history';
type AccountMenuAction = 'profile' | 'deposit' | 'withdrawal' | 'history' | 'support';

const REFRESH_MS = 5000;

export default function AppShell() {
  const { user } = useAuth();
  const { activeMode, setActiveMode, activeAccount, holdings, trades, demoPayoutTrades, realPayoutTrades, transactions, markets, refresh, executeDemoPayout, executeRealPayout, loading } = useApp();
  const [tab, setTab] = useState<Tab>('markets');
  const [now, setNow] = useState(() => Date.now());
  const [tradeTarget, setTradeTarget] = useState<{ symbol: string; side: TradeSide } | null>(null);
  const [selectedSymbol, setSelectedSymbol] = useState<string | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [profileOpen, setProfileOpen] = useState(false);
  const [supportOpen, setSupportOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [initialCashAction, setInitialCashAction] = useState<'deposit' | 'withdrawal' | null>(null);
  const [signOutError, setSignOutError] = useState<string | null>(null);
  const profileForPanel = profile ?? (user ? {
    id: user.id,
    full_name: '',
    phone: '',
    country: 'Kenya',
    phone_verified: false,
  } : null);

  const openProfile = useCallback((cashAction: 'deposit' | 'withdrawal' | null = null) => {
    setAccountMenuOpen(false);
    setSupportOpen(false);
    setInitialCashAction(cashAction);
    setProfileOpen(true);
  }, []);

  const handleSignOut = useCallback(async () => {
    setSignOutError(null);
    const { error } = await supabase.auth.signOut();
    if (error) {
      console.error('Sign out failed', error);
      setSignOutError('Could not sign out. Please try again.');
    } else {
      setAccountMenuOpen(false);
    }
  }, []);

  const handleAccountMenu = useCallback((action: AccountMenuAction) => {
    setAccountMenuOpen(false);
    if (action === 'profile') {
      openProfile();
      return;
    }
    if (action === 'deposit' || action === 'withdrawal') {
      openProfile(action);
      return;
    }
    if (action === 'history') {
      setProfileOpen(false);
      setSupportOpen(false);
      setInitialCashAction(null);
      setSelectedSymbol(null);
      setTab('history');
      return;
    }
    setProfileOpen(false);
    setInitialCashAction(null);
    setSelectedSymbol(null);
    setSupportOpen(true);
  }, [openProfile]);

  useEffect(() => {
    if (!user) {
      setProfile(null);
      return;
    }
    supabase
      .from('profiles')
      .select('id, full_name, phone, country, phone_verified')
      .eq('id', user.id)
      .maybeSingle()
      .then(({ data }) => {
        if (data) setProfile(data);
      });
  }, [user]);

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), REFRESH_MS);
    return () => clearInterval(id);
  }, []);

  const quotes: Record<string, LiveQuote> = useMemo(() => buildQuotes(markets, now), [markets, now]);

  const portfolioValue = useMemo(
    () =>
      holdings
        .filter((h) => h.account_id === activeAccount?.id)
        .reduce((sum, h) => sum + h.quantity * (quotes[h.symbol]?.price ?? 0), 0),
    [holdings, activeAccount, quotes],
  );

  const activeHoldings = holdings.filter((h) => h.account_id === activeAccount?.id);
  const activeTrades = trades.filter((t) => t.account_id === activeAccount?.id);
  const activeTx = transactions.filter((t) => t.account_id === activeAccount?.id);
  const activeDemoPayoutTrades = demoPayoutTrades.filter((t) => t.account_id === activeAccount?.id);
  const activeRealPayoutTrades = realPayoutTrades.filter((t) => t.account_id === activeAccount?.id);
  const handleAutoTrade = useCallback(
    async (symbol: string, side: 'buy' | 'sell', stake: number): Promise<string | null> => {
      if (!activeAccount) return 'No account selected.';
      const isReal = activeMode === 'real';
      if (!Number.isFinite(stake) || stake < 1 || stake > activeAccount.balance) return `The bot stake is larger than the available ${isReal ? 'real' : 'demo'} balance.`;

      const result = isReal
        ? await executeRealPayout(symbol, side, Number(stake.toFixed(2)))
        : await executeDemoPayout(symbol, side, Number(stake.toFixed(2)));
      if (typeof result === 'string') return result;
      return result.outcome === 'win'
        ? `WIN ${symbol} · Profit +${formatKES(result.profit)}`
        : `LOSS ${symbol} · Loss -${formatKES(result.stake)}`;
    },
    [activeAccount, activeMode, executeDemoPayout, executeRealPayout],
  );
  const selectedMarket = markets.find((m) => m.symbol === selectedSymbol) ?? null;
  const selectedCandles = useMemo(
    () => (selectedMarket ? buildCandles(selectedMarket, now) : []),
    [selectedMarket, now],
  );

  if (selectedMarket && quotes[selectedMarket.symbol]) {
    return (
      <div className="min-h-screen bg-ink-950 text-white">
        <Header
          activeMode={activeMode}
          setActiveMode={setActiveMode}
          profile={profileForPanel}
          menuOpen={accountMenuOpen}
          onToggleMenu={() => setAccountMenuOpen((open) => !open)}
        />
        <AccountSidebar
          open={accountMenuOpen}
          onClose={() => setAccountMenuOpen(false)}
          onMenuAction={handleAccountMenu}
          onSignOut={handleSignOut}
          profile={profileForPanel}
          email={user?.email ?? ''}
          signOutError={signOutError}
          walletBalance={activeAccount?.balance ?? null}
          walletLabel={activeMode === 'demo' ? 'Demo wallet' : 'Real wallet'}
        />
        <main className="w-full px-4 sm:px-6 lg:px-8 py-6 pb-28 sm:pb-6">
          <MarketDetail
            market={selectedMarket}
            quote={quotes[selectedMarket.symbol]}
            candles={selectedCandles}
            onBack={() => setSelectedSymbol(null)}
            onTrade={(symbol, side) => setTradeTarget({ symbol, side })}
          />
        </main>
        {tradeTarget && (
          <TradeModal
            symbol={tradeTarget.symbol}
            initialSide={tradeTarget.side}
            markets={markets}
            quotes={quotes}
            balance={activeAccount?.balance ?? 0}
            holdings={activeHoldings}
            onClose={() => setTradeTarget(null)}
            onDone={refresh}
          />
        )}
        {profileOpen && profileForPanel && (
          <ProfilePanel
            profile={profileForPanel}
            email={user?.email ?? ''}
            emailVerified={Boolean(user?.email_confirmed_at)}
            initialCashAction={initialCashAction}
            onClose={() => { setProfileOpen(false); setInitialCashAction(null); }}
            onSaved={setProfile}
          />
        )}
        {supportOpen && <SupportPanel onClose={() => setSupportOpen(false)} />}
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-ink-950 text-white">
      <Header
        activeMode={activeMode}
        setActiveMode={setActiveMode}
        profile={profileForPanel}
        menuOpen={accountMenuOpen}
        onToggleMenu={() => setAccountMenuOpen((open) => !open)}
      />
      <AccountSidebar
        open={accountMenuOpen}
        onClose={() => setAccountMenuOpen(false)}
        onMenuAction={handleAccountMenu}
        onSignOut={handleSignOut}
        profile={profileForPanel}
        email={user?.email ?? ''}
        signOutError={signOutError}
        walletBalance={activeAccount?.balance ?? null}
        walletLabel={activeMode === 'demo' ? 'Demo wallet' : 'Real wallet'}
      />

      <main className="w-full px-4 sm:px-6 lg:px-8 py-6 pb-28 sm:pb-6">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-6">
          <div className="bg-ink-900 border border-ink-700 rounded-xl p-4">
            <div className="flex items-center gap-2 text-xs text-slate-400 font-medium mb-1.5">
              {activeMode === 'demo' ? <Wallet className="w-3.5 h-3.5" /> : <CircleDollarSign className="w-3.5 h-3.5" />}
              {activeMode === 'demo' ? 'Demo Cash' : 'Real Cash'}
            </div>
            <p className="font-mono text-xl font-bold">{formatKES(activeAccount?.balance ?? 0)}</p>
          </div>
          <div className="bg-ink-900 border border-ink-700 rounded-xl p-4">
            <div className="flex items-center gap-2 text-xs text-slate-400 font-medium mb-1.5">
              <ArrowDownUp className="w-3.5 h-3.5" />
              Portfolio Value
            </div>
            <p className="font-mono text-xl font-bold">{formatKES(portfolioValue)}</p>
          </div>
          <div className="bg-ink-900 border border-ink-700 rounded-xl p-4">
            <div className="flex items-center gap-2 text-xs text-slate-400 font-medium mb-1.5">
              <TrendingUp className="w-3.5 h-3.5" />
              Total Equity
            </div>
            <p className="font-mono text-xl font-bold text-mint-400">{formatKES((activeAccount?.balance ?? 0) + portfolioValue)}</p>
          </div>
        </div>

        <MarketScanner
          markets={markets}
          quotes={quotes}
          scannedAt={now}
          activeMode={activeMode}
          onSelect={(symbol) => setSelectedSymbol(symbol)}
          onAutoTrade={handleAutoTrade}
        />

        <div className="flex gap-2 mb-5 overflow-x-auto">
          {(
            [
              ['markets', 'Markets'],
              ['portfolio', `Portfolio${activeHoldings.length ? ` (${activeHoldings.length})` : ''}`],
              ['history', 'History'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              onClick={() => setTab(key)}
              className={`px-4 py-2 rounded-lg text-sm font-semibold whitespace-nowrap transition-colors ${
                tab === key ? 'bg-ink-700 text-white' : 'text-slate-400 hover:text-white hover:bg-ink-850'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="py-20 text-center text-slate-500 text-sm">Loading your account…</div>
        ) : (
          <>
            {tab === 'markets' && (
              <MarketList
                markets={markets}
                quotes={quotes}
                onTrade={(symbol, side) => setTradeTarget({ symbol, side })}
                onSelect={(symbol) => setSelectedSymbol(symbol)}
              />
            )}
            {tab === 'portfolio' && (
              <Portfolio
                account={activeAccount}
                holdings={activeHoldings}
                markets={markets}
                quotes={quotes}
                onTrade={(symbol, side) => setTradeTarget({ symbol, side })}
              />
            )}
            {tab === 'history' && <HistoryPanel trades={activeTrades} demoPayoutTrades={activeDemoPayoutTrades} realPayoutTrades={activeRealPayoutTrades} transactions={activeTx} />}
          </>
        )}
      </main>

      {tradeTarget && (
        <TradeModal
          symbol={tradeTarget.symbol}
          initialSide={tradeTarget.side}
          markets={markets}
          quotes={quotes}
          balance={activeAccount?.balance ?? 0}
          holdings={activeHoldings}
          onClose={() => setTradeTarget(null)}
          onDone={refresh}
        />
      )}

      {profileOpen && profileForPanel && (
        <ProfilePanel
          profile={profileForPanel}
          email={user?.email ?? ''}
          emailVerified={Boolean(user?.email_confirmed_at)}
          onClose={() => { setProfileOpen(false); setInitialCashAction(null); }}
          initialCashAction={initialCashAction}
          onSaved={setProfile}
        />
      )}

      {supportOpen && <SupportPanel onClose={() => setSupportOpen(false)} />}

      <p className="w-full px-4 sm:px-6 lg:px-8 pb-6 text-center text-[11px] text-slate-600">
        Signed in as {user?.email} · Demo prices are simulated for practice. Trading involves risk.
      </p>
    </div>
  );}

function AccountSidebar({
  open,
  onClose,
  onMenuAction,
  onSignOut,
  profile,
  email,
  signOutError,
  walletBalance,
  walletLabel,
}: {
  open: boolean;
  onClose: () => void;
  onMenuAction: (action: AccountMenuAction) => void;
  onSignOut: () => void;
  profile: Profile | null;
  email: string;
  signOutError: string | null;
  walletBalance: number | null;
  walletLabel: string;
}) {
  if (!open) return null;

  return (
    <>
      <button aria-label="Close account menu" onClick={onClose} className="fixed inset-x-0 bottom-0 top-16 z-30 bg-black/35" />
      <aside className="fixed bottom-0 left-0 top-16 z-40 flex w-full max-w-sm flex-col overflow-y-auto border-r border-ink-700 bg-ink-900 shadow-2xl shadow-black/40">
        <div className="flex items-start justify-between border-b border-ink-700 px-6 py-5">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-mint-400">Account</p>
            <p className="mt-2 truncate text-base font-bold text-white">{profile?.full_name || 'Your account'}</p>
            <p className="mt-1 truncate text-xs text-slate-500">{email}</p>
          </div>
          <button
            onClick={onClose}
            aria-label="Close account menu"
            className="rounded-lg p-2 text-slate-500 transition-colors hover:bg-ink-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav aria-label="Account navigation" className="flex-1 px-3 py-4">
          <MenuAction icon={<UserRound className="h-4 w-4" />} label="Profile" detail="Personal details" onClick={() => onMenuAction('profile')} />
          <div className="mx-3 mb-2 mt-1 rounded-lg border border-ink-700 bg-ink-850 px-3 py-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-2">
                <Wallet className="h-4 w-4 shrink-0 text-mint-400" />
                <span className="truncate text-xs font-semibold text-white">{walletLabel}</span>
              </div>
              <span className="shrink-0 font-mono text-xs text-mint-400">{walletBalance === null ? '—' : formatKES(walletBalance)}</span>
            </div>
          </div>
          <MenuAction icon={<Plus className="h-4 w-4" />} label="Deposit funds" detail="Add money" onClick={() => onMenuAction('deposit')} />
          <MenuAction icon={<Minus className="h-4 w-4" />} label="Withdraw funds" detail="Take money out" onClick={() => onMenuAction('withdrawal')} />
          <MenuAction icon={<History className="h-4 w-4" />} label="Transaction history" detail="Trades and cash movements" onClick={() => onMenuAction('history')} />
          <MenuAction icon={<HelpCircle className="h-4 w-4" />} label="Support centre" detail="Get help" onClick={() => onMenuAction('support')} />
        </nav>

        <div className="border-t border-ink-700 px-3 py-4">
          {signOutError && <p className="mb-3 rounded-lg border border-coral-500/30 bg-coral-500/10 px-3 py-2 text-xs text-coral-300">{signOutError}</p>}
          <button
            onClick={onSignOut}
            className="flex w-full items-center gap-3 rounded-lg px-3 py-3 text-left text-sm font-semibold text-coral-300 transition-colors hover:bg-coral-500/10 hover:text-coral-200"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-coral-500/10">
              <LogOut className="h-4 w-4" />
            </span>
            Sign out
          </button>
        </div>
      </aside>
    </>
  );
}

function MenuAction({ icon, label, detail, onClick }: { icon: ReactNode; label: string; detail: string; onClick: () => void }) {
  return (
    <button onClick={onClick} className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left transition-colors hover:bg-ink-800">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-ink-800 text-mint-400">{icon}</span>
      <span className="min-w-0">
        <span className="block text-xs font-semibold text-white">{label}</span>
        <span className="mt-0.5 block truncate text-[10px] text-slate-500">{detail}</span>
      </span>
    </button>
  );
}

function Header({
  activeMode,
  setActiveMode,
  profile,
  menuOpen,
  onToggleMenu,
}: {
  activeMode: 'demo' | 'real';
  setActiveMode: (m: 'demo' | 'real') => void;
  profile: Profile | null;
  menuOpen: boolean;
  onToggleMenu: () => void;
}) {
  return (
    <header className="sticky top-0 z-30 bg-ink-900/95 backdrop-blur border-b border-ink-700">
      <div className="w-full px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="relative">
            <button
              onClick={onToggleMenu}
              title="Open account menu"
              aria-expanded={menuOpen}
              className="flex items-center gap-2 rounded-lg p-1.5 pr-2.5 text-slate-300 transition-colors hover:bg-ink-800 hover:text-white"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-mint-500/15">
                {menuOpen ? <X className="h-4 w-4 text-mint-400" /> : <Menu className="h-4 w-4 text-mint-400" />}
              </span>
              <span className="hidden max-w-24 truncate text-xs font-semibold sm:block">{profile?.full_name || 'Account'}</span>
            </button>

          </div>
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-mint-500 to-mint-600 flex items-center justify-center">
              <TrendingUp className="w-5 h-5 text-ink-950" strokeWidth={2.5} />
            </div>
            <span className="font-extrabold tracking-tight hidden sm:block">ZoomTrade KE</span>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-1 p-1 bg-ink-850 rounded-lg border border-ink-700">
          {(['demo', 'real'] as const).map((m) => (
            <button
              key={m}
              onClick={() => setActiveMode(m)}
              className={`px-4 py-1.5 text-xs font-bold rounded-md transition-colors ${
                activeMode === m
                  ? m === 'demo'
                    ? 'bg-mint-500 text-ink-950'
                    : 'bg-gold-500 text-ink-950'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {m === 'demo' ? 'DEMO' : 'REAL'}
            </button>
          ))}
        </div>
      </div>
    </header>
  );
}
