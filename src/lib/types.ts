export type AssetType = 'stock' | 'forex' | 'crypto';
export type AccountMode = 'demo' | 'real';
export type AccountStatus = 'active' | 'pending_verification' | 'suspended';
export type TradeSide = 'buy' | 'sell';

export interface Market {
  symbol: string;
  name: string;
  asset_type: AssetType;
  exchange: string;
  base_price: number;
  quote_currency: string;
}

export interface Profile {
  id: string;
  full_name: string;
  phone: string;
  country: string;
  phone_verified: boolean;
}

export interface Account {
  id: string;
  user_id: string;
  mode: AccountMode;
  status: AccountStatus;
  balance: number;
  currency: string;
}

export interface Holding {
  id: string;
  account_id: string;
  symbol: string;
  quantity: number;
  avg_price: number;
}

export interface Trade {
  id: string;
  account_id: string;
  symbol: string;
  side: TradeSide;
  quantity: number;
  price: number;
  total: number;
  created_at: string;
}

export type PayoutOutcome = 'win' | 'loss';

export type DemoPayoutOutcome = PayoutOutcome;

export interface DemoPayoutResult {
  outcome: DemoPayoutOutcome;
  stake: number;
  profit: number;
  total_return: number;
}

export interface DemoPayoutTrade extends DemoPayoutResult {
  id: string;
  account_id: string;
  user_id: string;
  symbol: string;
  side: TradeSide;
  created_at: string;
}

export type RealPayoutTrade = DemoPayoutTrade;

export interface Transaction {
  id: string;
  account_id: string;
  kind: 'deposit' | 'withdrawal' | 'trade' | 'bonus';
  amount: number;
  description: string;
  created_at: string;
}

export type CashRequestStatus = 'pending' | 'processing' | 'completed' | 'failed' | 'cancelled';

export interface CashRequest {
  id: string;
  account_id: string;
  user_id: string;
  kind: 'deposit' | 'withdrawal';
  amount: number;
  currency: string;
  provider: string;
  status: CashRequestStatus;
  provider_reference: string | null;
  created_at: string;
  updated_at: string;
}

export interface LiveQuote {
  price: number;
  change: number;
  changePct: number;
  history: number[];
}
