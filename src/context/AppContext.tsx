import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from './AuthContext';
import type { Account, CashRequest, DemoPayoutResult, DemoPayoutTrade, Holding, Market, RealPayoutTrade, Trade, Transaction } from '../lib/types';
import { quoteFor } from '../lib/pricing';

interface AppState {
  accounts: Account[];
  activeMode: 'demo' | 'real';
  setActiveMode: (m: 'demo' | 'real') => void;
  activeAccount: Account | null;
  holdings: Holding[];
  trades: Trade[];
  demoPayoutTrades: DemoPayoutTrade[];
  realPayoutTrades: RealPayoutTrade[];
  transactions: Transaction[];
  markets: Market[];
  refresh: () => Promise<void>;
  executeTrade: (symbol: string, side: 'buy' | 'sell', quantity: number, price: number) => Promise<string | null>;
  executeDemoTrade: (symbol: string, side: 'buy' | 'sell', quantity: number, price: number) => Promise<string | null>;
  executeDemoPayout: (symbol: string, side: 'buy' | 'sell', stake: number) => Promise<DemoPayoutResult | string>;
  executeRealPayout: (symbol: string, side: 'buy' | 'sell', stake: number) => Promise<DemoPayoutResult | string>;
  adjustDemoCash: (kind: 'deposit' | 'withdrawal', amount: number) => Promise<string | null>;
  requestRealCash: (kind: 'deposit' | 'withdrawal', amount: number) => Promise<{ error: string | null; requestId: string | null }>;
  settleRealCashRequest: (requestId: string) => Promise<string | null>;
  cashRequests: CashRequest[];
  loading: boolean;
}

const AppContext = createContext<AppState | null>(null);

export function useApp(): AppState {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
}

export function AppProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [holdings, setHoldings] = useState<Holding[]>([]);
  const [trades, setTrades] = useState<Trade[]>([]);
  const [demoPayoutTrades, setDemoPayoutTrades] = useState<DemoPayoutTrade[]>([]);
  const [realPayoutTrades, setRealPayoutTrades] = useState<RealPayoutTrade[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [markets, setMarkets] = useState<Market[]>([]);
  const [cashRequests, setCashRequests] = useState<CashRequest[]>([]);
  const [activeMode, setActiveMode] = useState<'demo' | 'real'>('demo');
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    if (!user) return;
    const [accountsRes, marketsRes] = await Promise.all([
      supabase.from('accounts').select('*').order('mode'),
      supabase.from('markets').select('*').order('asset_type').order('symbol'),
    ]);
    if (accountsRes.data) setAccounts(accountsRes.data);
    if (marketsRes.data) setMarkets(marketsRes.data);

    const accountIds = (accountsRes.data ?? []).map((a) => a.id);
    if (accountIds.length === 0) {
      setHoldings([]);
      setTrades([]);
      setDemoPayoutTrades([]);
      setRealPayoutTrades([]);
      setTransactions([]);
      setLoading(false);
      return;
    }

    const [holdingsRes, tradesRes, payoutRes, realPayoutRes, txRes, requestsRes] = await Promise.all([
      supabase.from('holdings').select('*').order('symbol'),
      supabase.from('trades').select('*').order('created_at', { ascending: false }).limit(100),
      supabase.from('demo_payout_trades').select('*').order('created_at', { ascending: false }).limit(100),
      supabase.from('real_payout_trades').select('*').order('created_at', { ascending: false }).limit(100),
      supabase.from('transactions').select('*').order('created_at', { ascending: false }).limit(100),
      supabase.from('cash_requests').select('*').order('created_at', { ascending: false }).limit(20),
    ]);
    if (holdingsRes.data) setHoldings(holdingsRes.data);
    if (tradesRes.data) setTrades(tradesRes.data);
    if (payoutRes.data) setDemoPayoutTrades(payoutRes.data);
    if (realPayoutRes.data) setRealPayoutTrades(realPayoutRes.data);
    if (txRes.data) setTransactions(txRes.data);
    if (requestsRes.data) setCashRequests(requestsRes.data);
    setLoading(false);
  }, [user]);

  useEffect(() => {
    if (!user) {
      setLoading(false);
      return;
    }
    setLoading(true);
    refresh();
  }, [user, refresh]);

  const activeAccount = accounts.find((a) => a.mode === activeMode) ?? null;

  const executeTrade = useCallback(
    async (symbol: string, side: 'buy' | 'sell', quantity: number, price: number): Promise<string | null> => {
      if (!activeAccount) return 'No account selected';
      const { error } = await supabase.rpc('execute_trade', {
        p_account_id: activeAccount.id,
        p_symbol: symbol,
        p_side: side,
        p_quantity: quantity,
        p_price: price,
      });
      if (error) return 'The trade could not be completed. Please try again.';
      await refresh();
      return null;
    },
    [activeAccount, refresh],
  );

  const executeDemoTrade = useCallback(
    async (symbol: string, side: 'buy' | 'sell', quantity: number, price: number): Promise<string | null> => {
      if (!activeAccount || activeAccount.mode !== 'demo') return 'Automatic trading is only available in demo mode.';
      const { error } = await supabase.rpc('execute_demo_trade', {
        p_account_id: activeAccount.id,
        p_symbol: symbol,
        p_side: side,
        p_quantity: quantity,
        p_price: price,
      });
      if (error) return 'The demo order could not be completed.';
      await refresh();
      return null;
    },
    [activeAccount, refresh],
  );

  const executeDemoPayout = useCallback(
    async (symbol: string, side: 'buy' | 'sell', stake: number): Promise<DemoPayoutResult | string> => {
      if (!activeAccount || activeAccount.mode !== 'demo') return 'Fixed-payout trades are only available in demo mode.';
      const { data, error } = await supabase.rpc('execute_demo_payout', {
        p_account_id: activeAccount.id,
        p_symbol: symbol,
        p_side: side,
        p_stake: stake,
      });
      if (error || !data || typeof data !== 'object') return 'The demo payout trade could not be completed.';

      const result = data as Record<string, unknown>;
      if (
        (result.outcome !== 'win' && result.outcome !== 'loss') ||
        typeof result.stake !== 'number' ||
        typeof result.profit !== 'number' ||
        typeof result.total_return !== 'number'
      ) {
        return 'The demo payout trade could not be completed.';
      }

      await refresh();
      return {
        outcome: result.outcome,
        stake: result.stake,
        profit: result.profit,
        total_return: result.total_return,
      };
    },
    [activeAccount, refresh],
  );

  const executeRealPayout = useCallback(
    async (symbol: string, side: 'buy' | 'sell', stake: number): Promise<DemoPayoutResult | string> => {
      if (!activeAccount || activeAccount.mode !== 'real') return 'Real payout trades are only available on the real account.';
      const { data, error } = await supabase.rpc('execute_real_payout', {
        p_account_id: activeAccount.id,
        p_symbol: symbol,
        p_side: side,
        p_stake: stake,
      });
      if (error || !data || typeof data !== 'object') return 'The real payout trade could not be completed.';

      const result = data as Record<string, unknown>;
      if (
        (result.outcome !== 'win' && result.outcome !== 'loss') ||
        typeof result.stake !== 'number' ||
        typeof result.profit !== 'number' ||
        typeof result.total_return !== 'number'
      ) {
        return 'The real payout trade could not be completed.';
      }

      await refresh();
      return {
        outcome: result.outcome,
        stake: result.stake,
        profit: result.profit,
        total_return: result.total_return,
      };
    },
    [activeAccount, refresh],
  );

  const adjustDemoCash = useCallback(
    async (kind: 'deposit' | 'withdrawal', amount: number): Promise<string | null> => {
      if (!activeAccount || activeAccount.mode !== 'demo') return 'Demo funding is only available in demo mode.';
      const { error } = await supabase.rpc('adjust_demo_cash', {
        p_account_id: activeAccount.id,
        p_kind: kind,
        p_amount: amount,
      });
      if (error) return 'The balance could not be updated. Please check the amount and try again.';
      await refresh();
      return null;
    },
    [activeAccount, refresh],
  );

  const requestRealCash = useCallback(
    async (kind: 'deposit' | 'withdrawal', amount: number): Promise<{ error: string | null; requestId: string | null }> => {
      if (!activeAccount || activeAccount.mode !== 'real') return { error: 'Real funding is only available on the real account.', requestId: null };
      const { data, error } = await supabase.rpc('create_real_cash_request', {
        p_account_id: activeAccount.id,
        p_kind: kind,
        p_amount: amount,
      });
      if (error) return { error: 'The payment request could not be created. Please check the amount and try again.', requestId: null };
      await refresh();
      const requestId = data && typeof data === 'object' && typeof (data as Record<string, unknown>).request_id === 'string'
        ? (data as Record<string, unknown>).request_id as string
        : null;
      return { error: null, requestId };
    },
    [activeAccount, refresh],
  );

  const settleRealCashRequest = useCallback(
    async (requestId: string): Promise<string | null> => {
      const { error } = await supabase.rpc('settle_real_cash_request', { p_request_id: requestId });
      if (error) return 'The payment could not be settled. Please try again.';
      await refresh();
      return null;
    },
    [refresh],
  );

  return (
    <AppContext.Provider
      value={{
        accounts,
        activeMode,
        setActiveMode,
        activeAccount,
        holdings,
        trades,
        demoPayoutTrades,
        realPayoutTrades,
        transactions,
        markets,
        refresh,
        executeTrade,
        executeDemoTrade,
        executeDemoPayout,
        executeRealPayout,
        adjustDemoCash,
        requestRealCash,
        settleRealCashRequest,
        cashRequests,
        loading,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export { quoteFor };
