import { HelpCircle, MessageCircle, ShieldCheck, X } from 'lucide-react';

interface Props {
  onClose: () => void;
}

const topics = [
  {
    title: 'How does Demo mode work?',
    body: 'Demo mode uses simulated prices and virtual KES so you can practise without risking real money.',
  },
  {
    title: 'What happens to Real deposits?',
    body: 'Real deposits stay pending until the payment provider confirms them. The real balance is not credited from the browser.',
  },
  {
    title: 'Can the auto-trader place live orders?',
    body: 'No. The auto-trader is restricted to Demo mode and cannot place REAL-account orders.',
  },
];

export default function SupportPanel({ onClose }: Props) {
  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <button aria-label="Close support" onClick={onClose} className="absolute inset-0 bg-black/70 backdrop-blur-sm" />
      <aside className="relative h-full w-full max-w-md overflow-y-auto border-l border-ink-700 bg-ink-900 p-6 shadow-2xl">
        <div className="mb-8 flex items-start justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-full bg-gold-500/15">
              <HelpCircle className="h-5 w-5 text-gold-400" />
            </div>
            <div>
              <h2 className="text-lg font-bold">Support centre</h2>
              <p className="text-xs text-slate-400">Quick answers about ZoomTrade KE</p>
            </div>
          </div>
          <button onClick={onClose} aria-label="Close support" className="rounded-lg p-2 text-slate-400 hover:bg-ink-800 hover:text-white">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-3">
          {topics.map((topic) => (
            <div key={topic.title} className="rounded-xl border border-ink-700 bg-ink-850 p-4">
              <p className="text-sm font-semibold text-white">{topic.title}</p>
              <p className="mt-2 text-xs leading-relaxed text-slate-400">{topic.body}</p>
            </div>
          ))}
        </div>

        <div className="mt-6 rounded-xl border border-mint-500/20 bg-mint-500/10 p-4">
          <div className="flex items-start gap-3">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-mint-400" />
            <div>
              <p className="text-sm font-semibold text-white">Trade safely</p>
              <p className="mt-1 text-xs leading-relaxed text-slate-400">Signals and simulated results are informational only. Trading involves risk, and past performance does not guarantee future results.</p>
            </div>
          </div>
        </div>

        <div className="mt-6 border-t border-ink-700 pt-6">
          <div className="flex items-start gap-3">
            <MessageCircle className="mt-0.5 h-5 w-5 shrink-0 text-slate-400" />
            <div>
              <p className="text-sm font-semibold text-white">Need more help?</p>
              <p className="mt-1 text-xs leading-relaxed text-slate-500">Keep your registered email and any payment request details ready when contacting the ZoomTrade KE support team.</p>
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
}
