import { useEffect, useMemo, useRef, useState } from 'react';
import { Activity, ArrowDownRight, ArrowUpRight, ChevronDown, ChevronUp, Minus, Play, Radar, ShieldAlert, Square, X } from 'lucide-react';
import { formatKES, formatPrice } from '../lib/format';
import { playBotControlSound, playTradeOutcomeSound } from '../lib/sounds';
import type { LiveQuote, Market } from '../lib/types';

type ScannerSignal = 'BUY' | 'SELL' | 'WAIT';

interface ScanResult {
  market: Market;
  quote: LiveQuote;
  signal: ScannerSignal;
  strength: number;
  momentum: number;
}

const AUTO_TRADE_INTERVAL_MS = 5000;

interface Props {
  markets: Market[];
  quotes: Record<string, LiveQuote>;
  scannedAt: number;
  activeMode: 'demo' | 'real';
  onSelect: (symbol: string) => void;
  onAutoTrade: (symbol: string, side: 'buy' | 'sell', stake: number) => Promise<string | null>;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

function thresholdFor(market: Market): number {
  if (market.asset_type === 'crypto') return 0.45;
  if (market.asset_type === 'forex') return 0.12;
  return 0.25;
}

function scanMarket(market: Market, quote: LiveQuote): ScanResult {
  const midpoint = Math.max(1, Math.floor(quote.history.length / 2));
  const earlyWindow = quote.history.slice(0, midpoint);
  const recentWindow = quote.history.slice(midpoint);
  const earlyAverage = earlyWindow.reduce((sum, value) => sum + value, 0) / Math.max(earlyWindow.length, 1);
  const recentAverage = recentWindow.reduce((sum, value) => sum + value, 0) / Math.max(recentWindow.length, 1);
  const momentum = earlyAverage === 0 ? 0 : ((recentAverage - earlyAverage) / earlyAverage) * 100;
  const threshold = thresholdFor(market);
  const signal: ScannerSignal = Math.abs(momentum) < threshold ? 'WAIT' : momentum > 0 ? 'BUY' : 'SELL';
  const strength = signal === 'WAIT'
    ? Math.round(clamp(42 + (1 - Math.abs(momentum) / threshold) * 14, 42, 56))
    : Math.round(clamp(55 + Math.abs(momentum) * 18, 55, 96));

  return { market, quote, signal, strength, momentum };
}

function signalStyles(signal: ScannerSignal): string {
  if (signal === 'BUY') return 'bg-mint-500/15 text-mint-400 border-mint-500/30';
  if (signal === 'SELL') return 'bg-coral-500/15 text-coral-400 border-coral-500/30';
  return 'bg-ink-800 text-slate-300 border-ink-600';
}

function SignalIcon({ signal }: { signal: ScannerSignal }) {
  if (signal === 'BUY') return <ArrowUpRight className="w-4 h-4" />;
  if (signal === 'SELL') return <ArrowDownRight className="w-4 h-4" />;
  return <Minus className="w-4 h-4" />;
}

export default function MarketScanner({ markets, quotes, scannedAt, activeMode, onSelect, onAutoTrade }: Props) {
  const [open, setOpen] = useState(false);
  const [autoTradeEnabled, setAutoTradeEnabled] = useState(false);
  const [autoTradeBusy, setAutoTradeBusy] = useState(false);
  const [autoTradeMessage, setAutoTradeMessage] = useState<string | null>(null);
  const [stakeText, setStakeText] = useState('200');
  const [runsText, setRunsText] = useState('5');
  const [minStrengthText, setMinStrengthText] = useState('90');
  const [runsRemaining, setRunsRemaining] = useState(0);
  const [runsCompleted, setRunsCompleted] = useState(0);
  const rankedResultsRef = useRef<ScanResult[]>([]);
  const autoTradeBusyRef = useRef(false);
  const results = useMemo(
    () => markets
      .map((market) => quotes[market.symbol] ? scanMarket(market, quotes[market.symbol]) : null)
      .filter((result): result is ScanResult => result !== null),
    [markets, quotes],
  );

  const rankedResults = useMemo(
    () => [...results].sort((a, b) => {
      const signalRank = (result: ScanResult): number => result.signal === 'WAIT' ? 0 : 1;
      return signalRank(b) - signalRank(a) || b.strength - a.strength;
    }),
    [results],
  );

  const buyCount = results.filter((result) => result.signal === 'BUY').length;
  const sellCount = results.filter((result) => result.signal === 'SELL').length;
  const waitCount = results.filter((result) => result.signal === 'WAIT').length;
  const topResults = rankedResults.slice(0, 5);
  const updatedAt = new Date(scannedAt).toLocaleTimeString('en-KE', { hour: '2-digit', minute: '2-digit' });
  const isRealPreview = activeMode === 'real';
  const stake = Number(stakeText);
  const runLimit = Number(runsText);
  const minStrength = Number(minStrengthText);
  const settingsValid = Number.isFinite(stake) && stake >= 1 && Number.isFinite(runLimit) && runLimit >= 1 && runLimit <= 100 && Number.isFinite(minStrength) && minStrength >= 55 && minStrength <= 96;

  useEffect(() => {
    rankedResultsRef.current = rankedResults;
  }, [rankedResults]);

  useEffect(() => {
    if (!autoTradeEnabled) return undefined;
    if (runsRemaining <= 0) {
      setAutoTradeEnabled(false);
      if (runLimit > 0) setAutoTradeMessage(`Completed ${runLimit} ${isRealPreview ? 'real runs' : 'demo runs'}.`);
      return undefined;
    }

    const intervalId = window.setInterval(async () => {
      if (autoTradeBusyRef.current) return;
      const candidate = rankedResultsRef.current.find((result) => result.signal !== 'WAIT' && result.strength >= minStrength);
      if (!candidate) {
        setAutoTradeMessage(`Waiting for a signal at or above ${minStrength}% strength.`);
        return;
      }

      autoTradeBusyRef.current = true;
      setAutoTradeBusy(true);
      const side = candidate.signal === 'BUY' ? 'buy' : 'sell';
      const message = await onAutoTrade(candidate.market.symbol, side, stake);
      if (message?.startsWith('WIN')) playTradeOutcomeSound('win');
      if (message?.startsWith('LOSS')) playTradeOutcomeSound('loss');
      setAutoTradeMessage(message ?? `${candidate.signal} ${candidate.market.symbol} demo run completed.`);
      setRunsRemaining((remaining) => Math.max(remaining - 1, 0));
      setRunsCompleted((completed) => completed + 1);
      autoTradeBusyRef.current = false;
      setAutoTradeBusy(false);
    }, AUTO_TRADE_INTERVAL_MS);

    return () => window.clearInterval(intervalId);
  }, [autoTradeEnabled, isRealPreview, minStrength, onAutoTrade, runLimit, runsRemaining, stake]);

  function toggleAutoTrade(): void {
    if (autoTradeEnabled) {
      playBotControlSound('stop');
      setAutoTradeEnabled(false);
      setRunsRemaining(0);
      setAutoTradeMessage('Bot paused.');
      return;
    }
    if (!settingsValid) {
      setAutoTradeMessage('Enter a stake of at least KES 1, 1–100 runs, and a 55–96% signal filter.');
      return;
    }
    playBotControlSound('start');
    setRunsRemaining(Math.floor(runLimit));
    setRunsCompleted(0);
    setAutoTradeMessage(`Ready for ${Math.floor(runLimit)} ${isRealPreview ? 'real runs' : 'demo runs'}.`);
    setAutoTradeEnabled(true);
  }

  if (!open) {
    return (
      <div className="fixed bottom-4 right-4 z-40 sm:bottom-6 sm:right-6">
        <button
          onClick={() => setOpen(true)}
          aria-label="Open market scanner"
          className="group flex items-center gap-3 rounded-2xl border border-gold-500/40 bg-ink-900/95 px-4 py-3 text-left shadow-2xl shadow-black/30 backdrop-blur transition-all hover:-translate-y-0.5 hover:border-gold-400/70 hover:bg-ink-850"
        >
          <span className="relative flex h-10 w-10 items-center justify-center rounded-xl bg-gold-500/15 text-gold-400">
            <Radar className="h-5 w-5" />
            <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-mint-400 ring-4 ring-ink-900 animate-pulse" />
          </span>
          <span>
            <span className="flex items-center gap-2 text-sm font-bold text-white">Market Scanner <ChevronUp className="h-4 w-4 text-slate-500 transition-transform group-hover:-translate-y-0.5" /></span>
            <span className="mt-0.5 block text-[11px] text-slate-400">{buyCount} buy · {sellCount} sell · live</span>
          </span>
        </button>
      </div>
    );
  }

  return (
    <div className="fixed bottom-4 right-4 z-40 w-[min(390px,calc(100vw-2rem))] sm:bottom-6 sm:right-6">
      <section className="overflow-hidden rounded-2xl border border-ink-600 bg-ink-900/95 shadow-2xl shadow-black/40 backdrop-blur">
        <div className="flex items-center justify-between border-b border-ink-700 px-4 py-3">
          <button onClick={() => setOpen(false)} className="flex items-center gap-3 text-left">
            <span className="relative flex h-9 w-9 items-center justify-center rounded-xl bg-gold-500/15 text-gold-400">
              <Radar className="h-4.5 w-4.5" />
              <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-mint-400 ring-2 ring-ink-900 animate-pulse" />
            </span>
            <span>
              <span className="flex items-center gap-2 text-sm font-bold text-white">Market Scanner <ChevronDown className="h-4 w-4 text-slate-500" /></span>
              <span className="mt-0.5 block text-[11px] text-slate-500">Scanning {results.length} markets · every 5 sec</span>
            </span>
          </button>
          <button onClick={() => setOpen(false)} aria-label="Close market scanner" className="rounded-lg p-1.5 text-slate-500 hover:bg-ink-800 hover:text-white">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid grid-cols-3 border-b border-ink-700 bg-ink-950/35">
          <div className="px-3 py-2.5"><p className="text-[9px] font-semibold uppercase tracking-wider text-slate-500">Buy</p><p className="mt-0.5 font-mono text-base font-bold text-mint-400">{buyCount}</p></div>
          <div className="border-x border-ink-700 px-3 py-2.5"><p className="text-[9px] font-semibold uppercase tracking-wider text-slate-500">Sell</p><p className="mt-0.5 font-mono text-base font-bold text-coral-400">{sellCount}</p></div>
          <div className="px-3 py-2.5"><p className="text-[9px] font-semibold uppercase tracking-wider text-slate-500">Wait</p><p className="mt-0.5 font-mono text-base font-bold text-slate-300">{waitCount}</p></div>
        </div>

        <div className="border-b border-ink-700 bg-ink-950/20 px-3 py-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <p className="text-xs font-semibold text-white">{isRealPreview ? 'Real account controls' : 'Demo auto-trader'}</p>
                <span className="rounded bg-mint-500/10 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-mint-400">{isRealPreview ? 'Real wallet' : 'Demo only'}</span>
              </div>
              <p className="mt-1 text-[10px] leading-relaxed text-slate-500">{isRealPreview ? 'Fixed-payout trades settled from your real wallet, every 5 seconds.' : 'Fixed-payout demo trades only. It waits for your signal filter and runs once every 5 seconds.'}</p>
            </div>
            <button
              onClick={toggleAutoTrade}
              aria-pressed={autoTradeEnabled}
              aria-label={isRealPreview ? 'Toggle real account controls' : 'Toggle demo auto-trader'}
              className={`relative h-6 w-11 shrink-0 rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${autoTradeEnabled ? 'bg-mint-500' : 'bg-ink-700'}`}
            >
              <span className={`absolute top-1 h-4 w-4 rounded-full bg-white shadow transition-transform ${autoTradeEnabled ? 'translate-x-6' : 'translate-x-1'}`} />
            </button>
          </div>
          <div className="mt-3 grid grid-cols-3 gap-2">
            <label className="text-[10px] text-slate-500">
              Stake per run
              <input
                type="number"
                min="1"
                step="1"
                value={stakeText}
                onChange={(event) => setStakeText(event.target.value)}
                disabled={autoTradeEnabled}
                className="mt-1 w-full rounded-md border border-ink-700 bg-ink-850 px-2 py-1.5 font-mono text-xs text-white outline-none focus:border-mint-500 disabled:opacity-50"
              />
            </label>
            <label className="text-[10px] text-slate-500">
              Runs
              <input
                type="number"
                min="1"
                max="100"
                step="1"
                value={runsText}
                onChange={(event) => setRunsText(event.target.value)}
                disabled={autoTradeEnabled}
                className="mt-1 w-full rounded-md border border-ink-700 bg-ink-850 px-2 py-1.5 font-mono text-xs text-white outline-none focus:border-mint-500 disabled:opacity-50"
              />
            </label>
            <label className="text-[10px] text-slate-500">
              Signal filter
              <input
                type="number"
                min="55"
                max="96"
                step="1"
                value={minStrengthText}
                onChange={(event) => setMinStrengthText(event.target.value)}
                disabled={autoTradeEnabled}
                className="mt-1 w-full rounded-md border border-ink-700 bg-ink-850 px-2 py-1.5 font-mono text-xs text-white outline-none focus:border-mint-500 disabled:opacity-50"
              />
            </label>
          </div>
          <div className="mt-2 grid grid-cols-3 gap-2 text-[10px] text-slate-500">
            <span>Stake <strong className="font-mono text-slate-300">{Number.isFinite(stake) ? formatKES(stake) : '—'}</strong></span>
            <span>Progress <strong className="font-mono text-slate-300">{runsCompleted}/{Number.isFinite(runLimit) ? Math.floor(runLimit) : 0}</strong></span>
            <span>Filter <strong className="font-mono text-slate-300">{Number.isFinite(minStrength) ? `${minStrength}%` : '—'}</strong></span>
          </div>
          {autoTradeMessage && (
            <p className={`mt-2 text-[10px] font-semibold ${autoTradeMessage.startsWith('WIN') ? 'text-mint-400' : autoTradeMessage.startsWith('LOSS') ? 'text-coral-400' : 'text-slate-400'}`}>
              {autoTradeBusy ? (isRealPreview ? 'Placing real trade…' : 'Placing demo trade…') : autoTradeMessage}
            </p>
          )}
          <button
            onClick={toggleAutoTrade}
            disabled={autoTradeBusy}
            className={`mt-3 flex w-full items-center justify-center gap-2 rounded-lg py-2.5 text-xs font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
              autoTradeEnabled ? 'bg-coral-500 text-ink-950 hover:bg-coral-400' : 'bg-mint-500 text-ink-950 hover:bg-mint-400'
            }`}
          >
            {autoTradeEnabled ? <Square className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            {autoTradeEnabled ? 'Stop bot' : 'Run bot'}
          </button>
        </div>

        <div className="max-h-[min(52vh,430px)] space-y-2 overflow-y-auto p-3">
          {topResults.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-500">The scanner is waiting for market data.</p>
          ) : (
            topResults.map((result) => {
              const positive = result.momentum >= 0;
              return (
                <button
                  key={result.market.symbol}
                  onClick={() => { onSelect(result.market.symbol); setOpen(false); }}
                  className="group w-full rounded-xl border border-ink-700 bg-ink-850/75 p-3 text-left transition-all hover:border-ink-600 hover:bg-ink-800"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate font-mono text-sm font-bold text-white">{result.market.symbol}</p>
                      <p className="mt-0.5 truncate text-[11px] text-slate-500">{result.market.name}</p>
                    </div>
                    <span className={`flex shrink-0 items-center gap-1 rounded-md border px-1.5 py-1 text-[10px] font-bold ${signalStyles(result.signal)}`}>
                      <SignalIcon signal={result.signal} /> {result.signal}
                    </span>
                  </div>
                  <div className="mt-3 flex items-center justify-between">
                    <span className="font-mono text-sm font-semibold text-white">{formatPrice(result.quote.price, result.market.quote_currency)}</span>
                    <span className={positive ? 'text-[11px] text-mint-400' : 'text-[11px] text-coral-400'}>{positive ? '+' : ''}{result.momentum.toFixed(2)}%</span>
                  </div>
                  <div className="mt-2 flex items-center gap-2">
                    <div className="h-1 flex-1 overflow-hidden rounded-full bg-ink-700">
                      <div className={`h-full rounded-full ${result.signal === 'BUY' ? 'bg-mint-400' : result.signal === 'SELL' ? 'bg-coral-400' : 'bg-slate-500'}`} style={{ width: `${result.strength}%` }} />
                    </div>
                    <span className="text-[10px] text-slate-500">{result.strength}%</span>
                  </div>
                </button>
              );
            })
          )}
        </div>

        <div className="flex items-start gap-2 border-t border-ink-700 px-3 py-2.5 text-[10px] leading-relaxed text-slate-500">
          <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-gold-400" />
          <p>{isRealPreview ? 'Real fixed-payout trades settle from your real wallet. Signals use simulated prices.' : 'Signals are advisory. The bot is demo-only and requires a 90% signal filter by default.'} Updated {updatedAt}.</p>
        </div>
        <div className="hidden items-center gap-1.5 px-3 pb-2 text-[10px] text-slate-600 sm:flex"><Activity className="h-3 w-3 text-mint-400" /> {isRealPreview ? 'Real wallet settlement · no broker' : 'Live simulated market scan'}</div>
      </section>
    </div>
  );
}
